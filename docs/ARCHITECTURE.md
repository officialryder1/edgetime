# EdgeTime — System Architecture (proposal, awaiting approval)

Status: **APPROVED by the owner on 2026-12-14** (decisions in §11). Supersedes the phase list in `PROJECT.md §5` and extends `docs/DATABASE.md` once approved.

Primary objective: a platform that **receives, processes and manages data from an external athletics camera / video-review ("VAR") timing system** whose hardware and protocol are **not yet known**. Everything below is designed so the hardware can be plugged in later without changing the core.

> Ground rule: nothing in this document assumes what the camera can do. Every hardware-provided field is optional in our contract, and capabilities are *declared by the adapter*, not presumed by the platform.

---

## 1. Current project state (inspected 2026-12-14)

| Area | State |
|---|---|
| Framework | Next.js 16.5.1 (App Router), React 19.3.1, **JavaScript** (`.jsx`), `output: 'export'` (static) |
| UI | Tailwind v4, shadcn/ui configured by hand (`components.json`, `components/ui/button.jsx`), brand tokens in `app/globals.css` |
| Backend | `@supabase/supabase-js` 2.120.0 + `@supabase/ssr` 0.12.7 installed; `lib/supabase/{client,server}.js` scaffolded; **no Supabase project, no schema** |
| Pages | Marketing homepage only |
| CI | `security-audit.yml` (npm ci, audit, build); Dependabot |
| Hosting | Hostinger static deploy — currently **not publishing new builds** (see `TODO.md`) |

Gaps against the brief: TypeScript, server runtime (API + WebSocket endpoints are impossible in a static export), database, auth, everything functional.

---

## 2. Architecture overview

```
 VENUE (may have poor internet)                       CLOUD
┌──────────────────────────────┐        ┌─────────────────────────────────────────────────┐
│ Camera / VAR timing system   │        │  Next.js app (server runtime, TypeScript)        │
│ (unknown protocol)           │        │   ├─ Public site: competitions, results,         │
│        │                     │        │   │  standings (SSR/ISR + Realtime)              │
│        ▼                     │        │   ├─ Admin & officials dashboard                 │
│ ┌──────────────────────────┐ │ HTTPS  │   └─ Ingest API  POST /api/ingest/v1/messages    │
│ │ EdgeTime Bridge (Node/TS)│─┼───────▶│        (HMAC-signed, idempotent, batched)        │
│ │  • Adapter (REST/WS/file/│ │        │                    │                             │
│ │    TCP… chosen later)    │ │◀───────┼── ack + cursor ────┘                             │
│ │  • Normalizer → canonical│ │        │                    ▼                             │
│ │    TimingMessage         │ │        │  Supabase                                         │
│ │  • Durable outbox(SQLite)│ │        │   ├─ Postgres: raw ingest log (append-only) →    │
│ │  • Retry, backoff, replay│ │        │   │  processing pipeline → provisional results → │
│ └──────────────────────────┘ │        │   │  review → official results (+ revisions)     │
│ Simulator adapter (testing)  │        │   ├─ Auth (users, roles via our tables + RLS)    │
└──────────────────────────────┘        │   ├─ Storage (finish images/clips, if provided)  │
                                        │   ├─ Realtime (results, review queue)           │
                                        │   └─ Edge Functions/cron (reprocessing, alerts) │
                                        └─────────────────────────────────────────────────┘
```

### Key decisions

1. **An EdgeTime Bridge sits between hardware and cloud.** A small TypeScript service running at the venue (laptop or mini-PC), or in the cloud if the hardware is cloud-connected.
   - *Why:* the camera's protocol is unknown and may need a persistent connection, serial/TCP, or file watching — none of which a serverless web app can host. Venue internet is unreliable, so the Bridge stores messages locally and forwards them when the connection returns.
   - The cloud only ever speaks **one protocol: our canonical contract over HTTPS** (WebSocket optional later). Supporting a new camera = writing one adapter in the Bridge.
2. **Raw data is immutable.** Every inbound message is stored exactly as received before any processing. Processing can be re-run from the raw log at any time (recovery, bug fixes, audits).
3. **Machines propose, humans approve.** Camera data only ever creates *provisional* results. Publication as *official* requires an authorised official's approval. Every change after that is a new revision with a reason.
4. **The app needs a server runtime.** Ingest endpoints, server-side auth and SSR results pages rule out the static export. Hosting options in §10.
5. **TypeScript throughout**, with the canonical contract defined once (Zod schemas) and shared by app, Bridge and simulator.

### Repository layout (target)

```
edgetime/
  app/                      Next.js routes
    (public)/               competitions, results, standings
    (dashboard)/            admin, officials, review queue
    api/ingest/v1/          ingest endpoints (Route Handlers)
  components/               shadcn/ui + app components
  lib/                      supabase clients, auth/permissions helpers
  packages/contract/        canonical TimingMessage schemas (Zod) + types — shared
  bridge/                   EdgeTime Bridge service
    adapters/               simulator/, rest-poll/, websocket/, file-drop/ (later: vendor-x/)
  supabase/migrations/      SQL migrations, RLS policies, seed
  tests/                    unit, integration (DB + RLS), end-to-end, simulator scenarios
  docs/                     ARCHITECTURE, DATABASE, DESIGN, INTEGRATION-CONTRACT
```

(npm workspaces; no extra monorepo tooling until needed.)

---

## 3. Hardware integration contract (hardware-independent)

We define **our** contract. Adapters translate whatever the hardware emits into it. Formal spec to live in `docs/INTEGRATION-CONTRACT.md` + `packages/contract`.

### 3.1 Envelope (every message)

| Field | Required | Meaning |
|---|---|---|
| `schema_version` | yes | Contract version, e.g. `1.0`. Unknown major → rejected, stored, flagged. |
| `source_id` | yes | Registered integration source (one per Bridge/device), issued by us. |
| `message_id` | yes | Unique per source (UUID or hardware ID). **Idempotency key** with `source_id`. |
| `sequence` | yes | Monotonic counter per source, assigned by the Bridge. Detects gaps and ordering. |
| `sent_at` | yes | When the Bridge sent it (Bridge clock). |
| `captured_at` | if known | When the hardware observed the event (hardware clock). |
| `type` | yes | One of the message types below. |
| `context` | optional | What the hardware says it belongs to: `competition_ref`, `event_ref`, `heat_ref`, `race_ref`. Hints only — never trusted blindly. |
| `payload` | yes | Type-specific body. |
| `raw` | optional | Original vendor payload, kept verbatim for audit. |

### 3.2 Message types (initial set)

| Type | Payload (all fields optional unless stated) | Purpose |
|---|---|---|
| `heartbeat` | `status`, `capabilities[]`, `clock` | Liveness, declared capabilities, clock drift tracking |
| `race_start` | `start_time` (required), `false_start`, `recall` | Gun / start signal |
| `finish_record` | `lane`, `bib`, `chip_id`, `time` *(required)*, `time_precision_ms`, `place`, `status` (OK/DNF/DQ/DNS), `confidence`, `media_ref` | One athlete crossing / one reading |
| `result_set` | `records[]` of `finish_record`, `is_final` | Whole heat in one message (many photo-finish systems export this way) |
| `wind_reading` | `value_mps`, `measured_at` | Wind gauge |
| `correction` | `corrects_message_id` (required), replacement payload, `reason` | Hardware-side correction |
| `media_available` | `media_ref`, `kind` (image/video), `checksum` | Finish image or clip ready for upload |
| `device_status` | `code`, `message`, `severity` | Faults, disconnects, warnings |

Times are carried as **integer milliseconds from race start** plus `time_precision_ms` (no floats), so we can store hardware precision faithfully and round only for display, per the applicable rules.

### 3.3 Transport (cloud side)

- `POST /api/ingest/v1/messages` — batch of 1–500 messages.
- Auth: per-source **HMAC-SHA256** signature over body + timestamp header; reject if the timestamp is more than ±5 min old (replay protection). Keys are hashed at rest and rotatable; optional IP allowlist.
- Response: per-message status (`accepted`, `duplicate`, `rejected` + reason) and the **highest contiguous sequence** the server holds (the *cursor*).
- `GET /api/ingest/v1/sources/{id}/cursor` — lets a reconnecting Bridge resume from the right place.
- Later, if needed: a WebSocket channel with the same envelope and ack semantics. The contract doesn't change, only the pipe.

### 3.4 Reliability rules

| Problem | Handling |
|---|---|
| **Duplicates** | Unique `(source_id, message_id)`; re-sent messages return `duplicate` and change nothing. Hardware-level duplicates (same reading, different ID) are caught in processing by matching lane/bib/time within a tolerance, then flagged for review rather than silently merged. |
| **Missing / invalid data** | Schema-validated at the edge. Invalid messages are **stored with errors** (never dropped) and appear in an "integration issues" queue. Missing optional fields lower match confidence; they don't crash the pipeline. |
| **Delayed data** | Ordered by `sequence`/`captured_at`, not arrival time. Late messages for a heat still in review are merged normally. For a heat already **official** they never overwrite: they create a *pending correction* that needs approval. |
| **Interrupted connections** | The Bridge writes every message to a durable local outbox *before* sending and deletes it only after the cloud acks it. Retries use exponential backoff with jitter. Heartbeat gaps raise a "source offline" alert on the dashboard. |
| **Reconnection & recovery** | On reconnect the Bridge fetches the cursor and replays everything after it. Sequence gaps on the server are reported to the Bridge for re-send. If the Bridge itself lost data, an official can import an export file from the hardware as a `result_set` (same pipeline). |
| **Corrections & audit** | Results are never updated in place. Every change creates a `result_revision` with author, reason and source message. All sensitive tables also have trigger-written audit rows. |
| **Clock drift** | Bridge reports its clock vs server time in heartbeats. Race times are relative to the race start, so drift affects ordering metadata, not performance marks. |

### 3.5 Simulator

`bridge/adapters/simulator` produces realistic heats from a real competition's start lists. Scenario flags control what goes wrong: duplicates, dropped messages, out-of-order delivery, delays, invalid payloads, unknown bibs, two athletes in one lane, disconnects mid-heat, late corrections, wind readings. It is used in automated tests and to demo the platform before hardware exists.

---

## 4. Processing pipeline

```
received ─▶ validated ─▶ normalized ─▶ deduplicated ─▶ matched ─▶ provisional ─▶ under review ─▶ approved (official) ─▶ published
   │            │                                       │                                            │
   └─ stored     └─ invalid → issues queue               └─ unmatched/low confidence → review queue   └─ later change → correction → re-approval
```

**Athlete identification matching.** For each finish record, candidates come only from the athletes **assigned to that heat**.

| Rule | Confidence |
|---|---|
| Bib matches **and** lane matches the heat assignment | High |
| Bib only, or chip only | Medium |
| Lane only | Low |
| Nothing matches, or several candidates | None → manual |

- Nothing is auto-approved. Confidence only orders the review queue and highlights conflicts: two records for one lane, one athlete matched twice, a bib not entered in the event, a time faster than a sanity threshold.
- Officials see the record, its candidates, the reasons for the confidence level, and media if the hardware provided any. They then confirm, reassign or reject it.

**Verification and approval.**
- A heat becomes official only when an official with the `approve_results` permission approves it.
- Optionally (a setting per competition) a second official must also sign off: one enters/verifies, the other approves.
- Approval locks the heat. Any later change is a correction with a written reason and needs re-approval.
- Public pages show *provisional*, *official* and *corrected* status explicitly.

---

## 5. Database schema

Extends `docs/DATABASE.md` (people, organizations, competitions, entries, regions/currency). Changes and additions:

### 5.1 Registry
- **organizations**: federations, councils, schools, clubs. `kind` covers `club` and `school`, so both are organizations with members.
- **athletes**, `athlete_affiliations` (athlete ↔ club/school with dates, so history survives transfers), `guardians` for minors.
- **bib_assignments**: `competition_id`, `athlete_id`, `bib`, `chip_id`. A bib is unique within a competition.

### 5.2 Competition structure
- **competitions**, **competition_events**, **age_groups**, **entries** (as in DATABASE.md).
- **heats** (race units), **heat_assignments** (`lane`/`order`, `entry_id`).
- **schedule_items**: time slots per round/heat, `venue_area` (track, pits, circles), `status`.

### 5.3 Integration (new)

| Table | Key columns | Notes |
|---|---|---|
| `integration_sources` | `id`, `organization_id`, `name`, `kind` (`simulator`/`bridge`/`manual_import`), `declared_capabilities jsonb`, `status`, `last_seen_at`, `last_sequence` | One per Bridge/device |
| `integration_credentials` | `source_id`, `key_id`, `secret_hash`, `created_at`, `revoked_at` | Rotation; plaintext shown once |
| `source_competition_links` | `source_id`, `competition_id`, `active_from/to` | Which source may post for which meet |
| `ingest_messages` | `id`, `source_id`, `message_id`, `sequence`, `type`, `schema_version`, `sent_at`, `captured_at`, `received_at`, `envelope jsonb`, `validation_status`, `validation_errors jsonb`, `processing_status` | **Append-only.** Unique (`source_id`, `message_id`) |
| `ingest_gaps` | `source_id`, `from_sequence`, `to_sequence`, `detected_at`, `resolved_at` | Recovery tracking |
| `timing_records` | `id`, `ingest_message_id`, `heat_id`, `lane`, `bib`, `chip_id`, `time_ms`, `time_precision_ms`, `place`, `status_code`, `hw_confidence`, `media_id`, `superseded_by` | Normalized output |
| `race_starts`, `wind_readings` | linked to `heat_id` | |
| `match_candidates` | `timing_record_id`, `entry_id`, `rule`, `confidence`, `chosen bool` | Explainable matching |
| `review_items` | `heat_id`, `kind` (`unmatched`/`conflict`/`late_data`/`invalid`/`duplicate_suspect`), `status`, `assigned_to`, `resolved_by`, `resolution` | Officials' queue |
| `media_assets` | `storage_path`, `kind`, `checksum`, `source_message_id` | Private bucket; signed URLs |

### 5.4 Results and audit

| Table | Key columns | Notes |
|---|---|---|
| `results` | `id`, `heat_id`, `entry_id`, `current_revision_id`, `state` (`provisional`/`official`/`corrected`/`withdrawn`) | One row per athlete per heat |
| `result_revisions` | `result_id`, `revision_no`, `time_ms`, `mark_cm`, `place`, `status_code`, `wind`, `origin` (`camera`/`manual`/`import`/`correction`), `source_timing_record_id`, `reason`, `created_by`, `created_at` | **Append-only** history |
| `heat_approvals` | `heat_id`, `approved_by`, `second_approver`, `approved_at`, `revoked_at`, `note` | |
| `standings` (view or materialized) | per event/age group/club, recomputed from official results | Public |
| `audit_log` | actor, action, table, row, before/after, at | Trigger-written; nobody (not even admins via the app) can edit or delete |

Append-only enforcement: no UPDATE/DELETE grants plus triggers that raise on modification for `ingest_messages`, `result_revisions` and `audit_log`.

---

## 6. Roles and permissions

Roles are **scoped**: platform-wide, per organization, or per competition. Stored in `role_assignments (user_id, role, scope_type, scope_id)` and checked in RLS through `security definer` helper functions.

| Role | Scope | Can |
|---|---|---|
| `platform_admin` | platform | Everything; verify organizations; manage global settings. Kept to very few people. |
| `org_admin` | organization | Manage the organization, its members, clubs/schools under it, its competitions |
| `competition_manager` | competition | Events, schedule, entries, heats, start lists, link integration sources |
| `integration_operator` | competition | Register/monitor sources, rotate keys, see ingest log and issues, import files. **Cannot approve results.** |
| `results_official` | competition | Work the review queue, match/reassign, enter manual results, propose corrections |
| `referee` (approver) | competition | Approve heats, approve corrections, revoke approval with reason |
| `club_manager` / `school_manager` | organization (club/school) | Manage their athletes and entries |
| `coach` | club/school | Enter and manage assigned athletes |
| `athlete` | self | Own profile, own entries, own results history |
| `public` (anonymous) | — | Published competitions, start lists, results, standings; public athlete fields only (no minors' personal data) |

**Separation of duties:** the person who matched or entered a result cannot be its only approver when two-step approval is on. Integration operators never approve.

---

## 7. Security risks and mitigations

| Risk | Mitigation |
|---|---|
| Spoofed or forged timing data | Per-source HMAC keys, timestamp window, source↔competition binding, optional IP allowlist, sources disabled when not linked to an active meet |
| Replay of captured requests | Timestamp window + `(source_id, message_id)` uniqueness |
| Result tampering (insider or bug) | Append-only revisions, approval locks, trigger audit log, two-person approval option, alerts on post-official changes |
| Broken access control / RLS gaps | Deny-by-default RLS on every table, automated RLS tests per role in CI, no service-role key in the browser, server-only modules |
| Privilege escalation via role tables | Only `org_admin`/`platform_admin` can write `role_assignments` within their scope (RLS-enforced); audit every role change |
| Leaked service-role or ingest keys | Env-only secrets, never in git (`.env*` ignored), rotation procedure, secret scanning in CI |
| Minors' personal data exposure | Public views expose only name/club/results; DOB, phone and guardian data are never public; NDPA (and future GDPR-style) consent and deletion workflows |
| Ingest flooding / DoS | Rate limit per source and IP, batch size cap, body size cap, auth checked before parsing large bodies |
| Malicious or oversized media | MIME/size checks, checksum, private bucket, signed short-lived URLs |
| Compromised venue laptop (Bridge) | Its key only allows posting for linked competitions; it cannot read data or approve; revoke from the dashboard |
| Supply-chain attack | Existing rules: exact pins, 7-day cooldown, `npm audit` gate, `--ignore-scripts`, Dependabot |
| XSS/CSRF in dashboard | React escaping, no `dangerouslySetInnerHTML` on user data, CSP headers, Server Actions origin checks, SameSite cookies |
| Clock/timezone errors in schedules | Store UTC + competition timezone; race times relative to race start |

---

## 8. Phased roadmap

Each phase ends with: deployed increment, green CI (lint, types, tests, audit), updated docs and `TODO.md`. Integration work starts as early as its dependencies allow, because it is the primary objective.

| # | Phase | Delivers | Depends on |
|---|---|---|---|
| **0** | **Foundation** | Convert to TypeScript; switch to server runtime + new hosting; Supabase project (dev + prod); migrations tooling; lint/test setup; RLS test harness; CI updated | Hosting decision |
| **1** | **Auth & RBAC** | Sign-up/login, scoped roles, permission helpers, admin dashboard shell, audit log | 0 |
| **2** | **Registry** | Organizations, clubs & schools, athletes + affiliations + guardians, admin screens | 1 |
| **3** | **Competitions** | Competitions, events, age groups, entries, bibs, heats & lanes, basic scheduling, start lists | 2 |
| **4** | **Integration core** ★ | Contract v1 (`packages/contract`), ingest API with HMAC + idempotency + cursor, raw log, validation, sources & keys UI, **simulator** | 3 (needs heats), can start contract work during 2–3 |
| **5** | **Processing & review** ★ | Normalization, dedupe, athlete matching, review queue, manual entry, approvals, corrections + revisions | 4 |
| **6** | **Public results** | Public competitions, start lists, live provisional/official results (Realtime), standings | 5 |
| **7** | **Bridge reliability** ★ | Bridge service with durable outbox, retry/backoff, reconnection + replay, gap recovery, offline drills via simulator, monitoring dashboard | 4 (in parallel with 5–6) |
| **8** | **Hardware adapter** | Adapter for the real camera system **once specs are available**; acceptance tests with recorded hardware data; WebSocket transport if needed | hardware docs |
| **9** | **Hardening & extras** | Security review, load test on a simulated championship, backups/runbooks; then payments, records/rankings, notifications | 6 |

★ = primary-objective work.

---

## 9. Testing strategy

- **Contract tests:** every message type has valid/invalid fixtures. Adapters must pass them.
- **Pipeline tests:** simulator scenarios run in CI against a local Supabase: duplicates, gaps, delays, disconnects, corrections. Each asserts the final official results and the audit trail.
- **RLS tests:** each role tries allowed and forbidden reads/writes.
- **End-to-end:** an organizer creates a meet → simulator runs heats → an official reviews and approves → public page shows official results.

---

## 10. Decisions needed from the owner (blocking Phase 0)

1. **Approve this architecture**, or name what to change.
2. **Hosting for the app** (needs a Node.js server runtime):
   - Hostinger Node.js hosting, if your plan supports it;
   - Vercel (simplest for Next.js);
   - a small VPS.

   The marketing site can stay on Hostinger either way.
3. **Bridge placement:** default is a venue laptop or mini-PC (assumes local hardware + unreliable internet). Change it if the hardware vendor turns out to offer a cloud API.
4. **Two-person approval:** on by default for championships, optional for small meets?
5. **Supabase region and plan:** no Africa region today. EU (Frankfurt or London) is the usual choice for Nigeria. Realtime and storage limits depend on the plan.
6. **TypeScript migration** of the existing marketing page (small; part of Phase 0).
7. **What happens to the earlier scope:** payments, records, rankings and notifications move to Phase 9 unless you want them earlier.

---

## 11. Owner decisions (2026-12-14)

| # | Decision |
|---|---|
| 1 | Architecture **approved**. |
| 2 | **App hosting: Hostinger** (Node.js hosting). Phase 0 removes `output: 'export'`, runs `next build` + `next start`, and moves the Hostinger site to a Node.js app deployment. Build uses webpack (`--webpack`) because Hostinger's build sandbox blocks Turbopack's loopback connections. |
| 3 | **The camera vendor will provide an API.** The exact API is still unknown, so the adapter design stays as in §3. The adapter for the vendor API can run **cloud-side** (webhook receiver or poller next to the app) instead of a venue laptop; keep the venue Bridge available for venues with unreliable internet or local-only hardware. Hostinger's ability to run a long-lived background worker must be checked in Phase 0; if not supported, the poller runs as a scheduled job or on a small separate host. |
| 4 | **Two-person approval on by default** (per-competition setting can turn it off). |
| 5 | **Supabase region: Frankfurt** (`eu-central-1`). |
| 6 | TypeScript, as required by the brief. |
| 7 | **Payments are the last phase** (Phase 9). Records, rankings and notifications also Phase 9. |
