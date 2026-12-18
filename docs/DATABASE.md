# EdgeTime — Database & Backend Plan (Supabase)

Status: **in progress.** Projects: prod `qlnecpfnzbxvcvhbtwmb`, dev `sdmoktbvviqkriynpelz` (both Frankfurt). Applied migrations are in `supabase/migrations/`; the project's `ensure_rls` event trigger auto-enables RLS on every new `public` table. Integration tables are specified in `docs/ARCHITECTURE.md §5`.

## 0. Implemented so far

| Migration | What |
|---|---|
| `20261214000000_harden_rls_auto_enable` / `…000100_ensure_rls_event_trigger` | RLS auto-enabled on every new `public` table; helper not callable over the API |
| `20261214000200_auth_rbac_audit` | `profiles`, `organizations`, `role_assignments` (scoped roles replace the `platform_role` column and `organization_members` table below), `private.*` permission helpers, append-only `audit_log` |
| `20261214000300_fk_indexes` | indexes on `created_by` / `granted_by` |
| `20261214000400_admin_user_lookup` | `admin_find_user(email)`, `admin_user_emails(ids[])`: SECURITY DEFINER, platform admins only (others get 42501, anon has no EXECUTE). Advisor warning 0029 accepted for these two. Tests: `supabase/tests/002_admin_user_lookup.sql` |
| `20261214000500_audit_skip_noop_updates` | `private.audit_row()` skips UPDATEs where nothing but `updated_at` changed. |
| `20261214000600_invitations` | `invitations` table (org admins/platform admins create and cancel; only the SHA-256 of the 256-bit link token is stored; 14-day expiry; single use). `invitation_preview(token)` (anon + authenticated, returns nothing without the right token, email masked) and `accept_invitation(token)` (signed-in, confirmed email must match, grants the role). Advisor warnings 0028/0029 accepted for these two. Tests: `supabase/tests/003_invitations.sql` (20 checks) |
| `20261215000000_competitions` | `competitions` (profile track_and_field/road_race, level, status draft/published/cancelled, start/end as instants plus the venue `timezone`, venue/city/region/country, about, contact). Members of the organization see drafts; the public sees published or cancelled ones of verified organizations. Org admins create and delete drafts; org admins and `competition_manager`s edit (`private.can_manage_competition`). Trigger: publishing needs a verified organization, sets `published_at`; a competition cannot move organization. FK `role_assignments.competition_id → competitions`. Audited. Tests: `supabase/tests/004_competitions.sql` (21 checks) |
| `20261215000100_events_schedule` | `event_definitions` (46-event catalogue: code, category, result type, lanes, wind, `road_race_profile`), `age_groups` (per competition, ages on 31 Dec), `competition_events` (event × sex × age group, unique; mixed only for relays), `event_rounds` (qualification/heat/quarterfinal/semifinal/final_b/final, `starts_at`, Q `advance_by_place` and q `advance_by_time`, never on finals). A new event gets its final automatically. Read via `private.can_view_competition`; writes via `private.can_manage_competition`. Audited. Tests: `supabase/tests/005_events_schedule.sql` (21 checks) |
| `20261217000000_start_lists` | `heats` (round, number, optional `lanes`) and `heat_assignments` (round, heat, entry, `position` = lane in lane events, order otherwise). Composite FK keeps the heat in the same round; one place per entry per round; unique position per heat, deferred so swaps work; trigger `private.guard_heat_assignment` (entry in the round's event, lane ≤ lanes). `public.save_start_list(round, lanes, jsonb)` replaces a round's list atomically; `public.move_start_list_place(assignment, heat, position)` moves and swaps. Both SECURITY INVOKER. Access via `private.can_manage_round` (competition managers); no anon. Audited. Tests: `supabase/tests/007_start_lists.sql` (17 checks) |
| `20261218000000_results` | Enum `result_status` (ok, dns, dnf, dq, nm). `competitions.two_person_approval` (default true), `heats.wind` (−9.9 to 9.9). `result_revisions` append-only (mark as integer: ms, cm or points; `(status='ok') = (mark is not null)`; per-athlete wind for jumps; note, reason; revision_no per heat × entry), view `current_results` (security_invoker, latest revision). `heat_approvals` (one active per heat; revoke once with a reason; insert checks complete results, not already official, two-person rule). Correcting an official heat needs a reason and withdraws the approval. A heat with results cannot be deleted or have its start list changed (`has_results`). `public.save_heat_results(heat, wind, jsonb, reason)` SECURITY INVOKER, writes only changed rows. Access: `private.can_enter_results` (managers, results officials, referees), `private.can_approve_results` (managers, referees). Audited. Tests: `supabase/tests/008_results.sql` (33 checks) |
| `20261219000000_public_results` | Public read access without opening any table to anon: `public.public_round_heats(round)` (every athlete on a round's start lists with bib, name, club, country, scratched, heat wind and current result; heat `official`, `corrected` = an approval was ever withdrawn, `official_at`) and `public.public_round_progress(competition)` (heats, heats with results, official heats per round). SECURITY DEFINER, STABLE, granted to anon and authenticated; rows only when `private.can_view_competition` allows. Never returns date of birth, sex, authors, notes or correction reasons. Tests: `supabase/tests/009_public_results.sql` (17 checks) |
| `20261220000000_timing_numbers` | `competition_events.timing_number`: a permanent whole number per event (1–9999, unique per competition), assigned on insert from `private.timing_counters` and never reused or changed (update trigger keeps it). FinishLynx files name races event-round-heat with it. Tests: `supabase/tests/010_timing_numbers.sql` (7 checks) |
| `20261221000000_athlete_profiles` | `athlete_profiles`: one row per account (first and last name, date of birth, sex, optional club or school as text, accepted terms version and time). Own row only (RLS + column grants; no anon access). Filled by `/onboarding`. Tests: `supabase/tests/011_athlete_profiles.sql` (7 checks) |
| `20261222000000_registrations` | Athlete registration. `competitions.entries_close_at` (empty: open until the start). `registrations`: one request per account per event (pending, accepted, declined, with the organizer's note); athletes create them only through `register_for_events()` (published competition, before the deadline, events that fit them, checked by `private.entry_problem()`, now shared with the entries guard) and may delete their own pending ones. `decide_registration()` (competition managers): accept adds the athlete to the organization's registry (`athletes.user_id`, club matched by name) and an ordinary entry; decline keeps the note. Name, sex and birth date in `athlete_profiles` lock while a request is pending or accepted. Organizers read the profiles of athletes who asked to enter their competitions. On dev it went in as two steps (`registrations`, then `registrations_revoke_anon`); the file is the combined result. Tests: `supabase/tests/012_registrations.sql` (25 checks) |
| `20261223000000_coach_athletes_flags_banners` | Coaches enter their athletes. `managed_athletes` (an account's own list: names, birth date, sex, club, country; RLS own rows; organizers see those entered in their competitions; name/sex/birth date lock while a request is pending or accepted; delete refused then). `registrations.managed_athlete_id` (null: the account holder), unique (event, account, athlete) with nulls not distinct. `register_for_events(p_competition, p_events, p_athlete default null)` (refuses `athlete_not_yours`). `decide_registration` creates one registry athlete per organization (`athletes.managed_athlete_id`, unique per organization) and copies the country. A coach's requests no longer lock or expose the coach's own profile. `athlete_profiles.country_code` (default NG). `competitions.banner_path` (must sit under the competition's id) and public Storage bucket `competition-banners` (2 MB, JPEG/PNG/WebP; select, insert, delete for that competition's managers). Tests: `supabase/tests/013_coach_athletes.sql` (26 checks) |
| `20261224000000_relay_teams` | Relay teams. `entries.athlete_id` may be null; `entries.team_name` (1–60 characters, unique per event ignoring case and spaces); an entry is an athlete or a team, never both, and a team only enters a relay (`teams_only_in_relays`). `relay_members` (entry, athlete, leg 1–6: 1–4 run, 5–6 reserves; unique leg and athlete per team), checked by `private.guard_relay_member`: same organization, fits the event (`private.entry_problem(..., p_as_member)`), one team per event (`already_in_another_team`), mixed relays two women and two men (`mixed_two_each`); RLS for competition managers; audited. `save_relay_members(p_entry, p_athletes)` (SECURITY INVOKER) replaces a team's members. `public_round_heats` adds `team_name` and `runners`. Tests: `supabase/tests/014_relays.sql` (22 checks) |
| `20261225000000_relay_registration` | Coaches ask to enter relay teams. `registrations.team_name` and `team_members` (uuid[] of 4–6 managed athletes: legs 1–4, then reserves; a team request has no `managed_athlete_id`); unique (event, account, athlete, team name) with nulls not distinct. `register_relay_team(p_competition, p_event, p_team_name, p_athletes)` (refuses `not_a_relay`, `team_name_required`, `four_to_six_runners`, `runner_twice`, `runner_<entry problem>`, `mixed_two_each`, `team_already_asked`, `already_in_another_team`; replaces a declined request of the same name). `private.registry_athlete(org, user, managed)` finds or creates the registry athlete; `decide_registration` accepts teams too (`team_name_taken`). Team requests lock runners' details and block removing them, do not lock the coach's own, and organizers see the runners but not the coach's profile. Tests: `supabase/tests/015_relay_registration.sql` (24 checks) |
| `20261226000000_public_participants` | Public Participants tab: `public.public_competition_participants(competition)` returns every entry (entry, event, athlete or team, name, club, country, bib, relay runners legs 1–4, scratched). SECURITY DEFINER, STABLE, granted to anon and authenticated; rows only when `private.can_view_competition` allows, like `public_round_heats`. Never returns date of birth, contact details or pending requests. Tests: `supabase/tests/016_public_participants.sql` (7 checks) |
| `20261227000000_relay_runner_bibs` | `allocate_bibs` also numbers relay runners (legs and reserves) who have no individual entry; same signature, checks and grants. DB test in `014_relays.sql`. On dev and prod (owner approved 2026-12-16; function md5 identical, prod lacks only the dev-only `service_role` grant). |
| `20261228000000_round_bests` | Personal and season bests: `public.round_bests(round)` returns, per individual entry on the round's start list, the best earlier mark in the same event code (`pb`) and in the same calendar year (`sb`). Counts official heats only, status ok, of published competitions or this one, earlier by round start (or competition start); not wind-aided (> +2.0, heat wind for track, athlete wind for jumps; no reading counts); the same person = same registry athlete, same `user_id` or same `managed_athlete_id`. SECURITY DEFINER, STABLE, gated by `private.can_view_competition`, granted to anon and authenticated. DB test `017_round_bests.sql`. On dev and prod (owner approved 2026-12-16; function md5 identical, prod lacks only the dev-only `service_role` grant). |
| `20261229000000_competition_viewer_role` | Adds `competition_viewer` to `app_role` (alone, because a new enum value cannot be used in the transaction that adds it). |
| `20261229000100_competition_access` | Per-competition access. Roles on one competition: `competition_manager` (Admin), `referee` (enter and approve results), `results_official` (enter results), `competition_viewer` (Read). `private.is_competition_staff(comp)` = managers plus those three; `private.is_round_staff(round)`; `private.can_grant_competition_role(comp, role)`: platform and org admins any of the four, the competition's managers all but manager. Staff now read the competition (also as draft), its age groups/events/rounds (`can_view_competition` widened), entries, bibs, heats, lanes, result revisions, approvals, relay members, and only the athletes and clubs entered in it (not registrations or athlete profiles). Managers see the competition's `role_assignments` and those people's profiles (`can_view_profile` widened); grants and removals of competition roles follow `can_grant_competition_role`. `invitations.competition_id` (nullable, cascade): competition invitations carry a competition role, a trigger sets their `organization_id` to the competition's; `invitation_preview` also returns `competition_id`, `competition_name`; `accept_invitation` grants competition invitations on the competition and returns its id. DB test `018_competition_access.sql` (33/33 on dev; `003` rerun 20/20). On dev and prod (owner approved 2026-12-16; 43 items identical: functions, policies, constraints, role list). |
| `20261230000000_scoring` | Team and individual scoring. `competitions.scoring_points smallint[]` (default `{8,7,6,5,4,3,2,1}`, empty = no scoring; at most 12 places, 1 to 99 points; managers update it). `public.competition_scoring(competition)` returns every result of every `final` round whose heats are all officially approved (scratched entries left out): event, sex, age group (+ order), result type, relay flag, entry, athlete, names, country, club (for relays the runners' club when all four share one, else null), team name, status, mark. SECURITY DEFINER, STABLE, gated by `private.can_view_competition`, granted to anon and authenticated. Standings are computed in `lib/scoring.ts` (ties share points; relays count for teams only; tables overall, women, men, per age group; top scorers by sex). DB test `019_scoring.sql` (11/11 on dev). On dev and prod (owner approved 2026-12-17; function, check and default identical). |
| `20261231000000_event_visibility` | Hide an event from the public. `competition_events.hidden` (default false; managers update it, new update policy). `private.can_view_event(event)`: visible with its competition, and if hidden only to the meet's staff. Read policies of `competition_events` and `event_rounds` use it; `public_round_heats`, `public_round_progress`, `public_competition_participants`, `round_bests` and `competition_scoring` now check `can_view_event` (bodies otherwise unchanged; the meet's staff still get hidden events). Trigger `registrations_event_visible` refuses entry requests for hidden events (`event_hidden`). `private.is_competition_staff` is now also executable by anon (the read policy calls it; always false for anon). On dev this went in as three steps (`event_visibility`, `_policy_fix`, `_policy_fix_2`); the file is the combined result. DB test `020_event_visibility.sql` (13/13 on dev). On dev and prod (owner approved 2026-12-17; prod got the combined file in one step; 18 items identical). |
| `20270101000000_competition_extras` | Quick wins from the Roster comparison. `competitions.stream_url` and `sponsor_url` (https only, at most 300, checked in the app and the database), `sponsor_name` (1–120), `hide_scratched` (default false; the public participants list leaves out scratched entries, display only). Insert/update granted to authenticated like the other columns. On dev and prod (owner approved 2026-12-17; fingerprint 8d8c9337… identical). |
| `20270102000000_bib_ranges` | Bib ranges by age group. `allocate_bibs` gains `p_age_group uuid default null` (old 3-argument version dropped; calls without it behave as before). When given, only athletes entered in that age group's events, individually or as relay runners, are numbered. DB test `021_bib_ranges.sql` (6/6 on dev). On dev and prod (owner approved 2026-12-17; function body identical, md5 87255ee0…; dev also grants service_role by default). |
| `20270103000000_copy_competition_setup` | "Use as template". `public.copy_competition_setup(p_from, p_to)` (security invoker; caller must manage both meets; target must have no events or age groups, else `target_not_empty`). Copies scoring points, age groups, events (in the old timing-number order; hidden flag kept) and rounds with advancement rules; round times move by whole days between the two start dates (venue time zone). Never copies athletes, entries, bibs or results. Console: box on an empty meet's Events page. DB test `022_copy_competition_setup.sql` (8/8 on dev). On dev and prod (owner approved 2026-12-17; function body identical, md5 97308367…). |
| `20270104000000_field_attempts` | Field events attempt by attempt. `field_attempts` (horizontal: attempt 1–6 as mark/foul/pass with wind; vertical: one cell per bar height, o/xo/xxo/xxx/x/xx/-/x-/xx-), RLS = results staff, audited; trigger `field_attempts_guard` withdraws an official heat's approval (reason via `edgetime.reason`). `heats.bar_heights int[]`. `result_revisions.tiebreak int[]` (distance: other marks best first; height: failures at best, total failures), carried by `current_results`, `save_heat_results` (same signature), `public_round_heats` and `competition_scoring` (both dropped and recreated with the extra column, grants restored). `save_field_attempts(heat, entry, attempts, result, reason)` replaces one athlete's attempts and saves the result in one step. `public_field_attempts(round)` for anon (checks `can_view_event`). On dev applied as `field_attempts` + `field_attempts_fix` (trigger instead of calling `withdraw_approval`, which users may not run); the file is the combined result. DB test `023_field_attempts.sql` (7/7 on dev). On dev and prod (owner approved 2026-12-18; prod got the combined file in one step; fingerprint aba4f63d… identical). |
| `20261216000000_athletes_entries` | `clubs` and `athletes` per organization (athlete: name, sex female/male, optional birth date, country, club; a club must be of the same organization via a composite FK, removing a club leaves athletes clubless). `entries` (athlete × competition event, `entry_mark` like 10.45 / 1:52.30 / 7.82, status entered/scratched; composite FK keeps the event in the same competition). `bibs` (one number per athlete per competition, unique number per competition). Trigger `private.guard_entry`: same organization, sex matches, age on 31 Dec within the age group (birth date required), relays refused until teams exist. `public.allocate_bibs(competition, start, 'name'|'club')` is SECURITY INVOKER. Clubs/athletes readable and writable only via `private.can_manage_org_athletes` (platform admin, org admin, competition manager of one of its competitions); entries/bibs via `private.can_manage_competition`. No anon access. Audited. Tests: `supabase/tests/006_athletes_entries.sql` (28 checks) |
| `20261215000200_tidy_competition_policies` | One select policy per role on `competitions` (anon: public ones; authenticated: public ones plus their organization's or ones they manage), checked on the row's own columns so INSERT … RETURNING works. `accept_invitation` executable only by `authenticated` |

Roles (`app_role`): platform `platform_admin`; organization `org_admin`, `club_manager`, `school_manager`, `coach`; competition `competition_manager`, `integration_operator`, `results_official`, `referee`. Organization kinds: `federation`, `sports_council`, `school`, `university`, `club`, `private_organizer`; location is `country_code` + free-text `region` until the reference tables exist. Tests: `supabase/tests/`.

## 1. Architecture

```
Browser (Next.js pages, shadcn UI)
   │  supabase-js with the public anon key — every query is filtered by Row Level Security
   ▼
Supabase
   ├─ Postgres  (tables below, RLS on every table)
   ├─ Auth      (email + password, magic link; phone OTP later)
   ├─ Storage   (meet banners, organizer logos, result PDFs; private bucket for documents)
   ├─ Realtime  (live results: clients subscribe to `results` for one competition)
   └─ Edge Functions (server-only work: payment webhooks, seeding, emails/SMS) — use the service-role key, never shipped to the browser
```

### Hosting decision (DECIDED: Next.js server on Hostinger Node.js)

The site is a **static export** on Hostinger today. Supabase works from a static site (all calls are client-side, protected by RLS, server work in Edge Functions), but competition pages would not be server-rendered, which hurts SEO and first load on slow networks.

| Option | Pros | Cons |
|---|---|---|
| **1. Stay static + Supabase** | Keeps current Hostinger deploy. Cheapest. | Competition pages render client-side (weaker SEO, slower first paint). No server actions/middleware. |
| **2. Next.js server (recommended)**: Hostinger Node.js hosting or Vercel; remove `output: 'export'` | SSR/ISR competition pages, server actions, cookie auth via `@supabase/ssr` (already installed, `lib/supabase/server.js`). | Needs a Node-capable plan; Hostinger build settings change again. |

Recommendation: **Option 2**, because public competition and results pages are the product's front door and must be fast and indexable.

## 2. Conventions

- `uuid` primary keys (`gen_random_uuid()`), `created_at`/`updated_at timestamptz` on every table.
- Money stored in **minor units** (`amount_minor bigint`) with a `currency` code (ISO 4217) on each competition/order; `NGN` first. (Column names below say `_kobo`; implement them as `_minor` + `currency`.)
- Times stored as **integer milliseconds** (track) or **integer centimetres** (field) plus a display string. Never floats.
- Enums as Postgres enum types. Soft delete only where history matters (`archived_at`).
- **RLS enabled on every table, deny by default.** Policies listed in §4.
- Personal data of minors is never selectable by the public role.

## 3. Schema

### Reference data
- **countries** — ISO 3166 `code`, `name`, default `currency`, default `timezone`. Seed Nigeria first.
- **regions** — `country_code`, `code`, `name`, `zone` (nullable; for Nigeria the six geopolitical zones). Nigeria: 36 states + FCT. Tables below say `state_code`; implement as `region_id`.
- **event_definitions** — catalogue: `code` (`100m`, `LJ`, `4x100m`…), `name`, `kind` (`track` | `field` | `relay` | `combined`), `measure` (`time` | `distance` | `height` | `points`), `wind_measured bool`.

### People and organizations
- **profiles** — 1:1 with `auth.users`. `id` (= auth uid), `full_name`, `phone`, `platform_role` (`user` | `platform_admin`).
- **organizations** — the agencies: `name`, `slug`, `kind` (`federation` | `state_council` | `school` | `university` | `club` | `private`), `state_code`, `logo_path`, `verified_at`.
- **organization_members** — `organization_id`, `user_id`, `role` (`owner` | `admin` | `official` | `staff`). Unique (`organization_id`, `user_id`).
- **clubs** — `name`, `state_code`, `organization_id` (nullable; a club may itself be an organization).
- **athletes** — `user_id` (nullable: a coach/club can manage an athlete without an account), `first_name`, `last_name`, `sex`, `date_of_birth`, `state_code` (represents), `club_id`, `institution`, `is_minor` (generated from DOB), `guardian_name`, `guardian_phone`, `guardian_consent_at`, `public_profile bool`.
- **athlete_managers** — coaches/clubs allowed to enter an athlete: `athlete_id`, `user_id`, `relationship`.

### Competitions
- **competitions** (built 2026-12-15 in a narrower form, see the migration table above; registration windows, banner and sanction flags come later) — `organization_id`, `name`, `slug`, `status` (`draft` | `published` | `registration_open` | `registration_closed` | `in_progress` | `completed` | `cancelled`), `starts_at`, `ends_at`, `timezone` (default `Africa/Lagos`), `registration_opens_at`, `registration_closes_at`, `venue_name`, `address`, `state_code`, `lga`, `about` (markdown), `banner_path`, `is_sanctioned`, `highlighted`.
- **age_groups** — per competition: `name` (`U18`, `Senior`), `min_birth_date`, `max_birth_date`.
- **competition_events** — an event offered in a competition: `competition_id`, `event_definition_id`, `sex`, `age_group_id`, `fee_kobo`, `entry_cap`, `entry_standard`, `scheduled_at`, `round` (`heat` | `semi` | `final` | `timed_final`), `status`.

### Entries and payments
- **entries** — `competition_event_id`, `athlete_id`, `entered_by` (user), `entry_mark` (seed mark), `status` (`pending_payment` | `confirmed` | `withdrawn` | `rejected`), `bib_number`. Unique (`competition_event_id`, `athlete_id`).
- **orders** — groups entries into one checkout: `user_id`, `competition_id`, `amount_kobo`, `status` (`pending` | `paid` | `failed` | `refunded` | `partially_refunded`).
- **order_items** — `order_id`, `entry_id`, `amount_kobo`.
- **payments** — `order_id`, `provider` (`paystack` | `flutterwave` | `bank_transfer`), `provider_reference` (unique — idempotency), `amount_kobo`, `status`, `raw_event jsonb`, `verified_at`. Written **only** by the payment-webhook Edge Function.

### Start lists and results
- **heats** — `competition_event_id`, `number`, `scheduled_at`, `wind` (for the heat), `status` (`scheduled` | `in_progress` | `official`).
- **heat_assignments** — `heat_id`, `entry_id`, `lane` (track) or `order` (field).
- **results** — `heat_id`, `entry_id`, `place`, `mark_ms` / `mark_cm` / `points`, `mark_display`, `wind`, `status_code` (`OK` | `DNS` | `DNF` | `DQ` | `NM`), `is_official`, `entered_by`, `entered_at`. Realtime-enabled.
- **field_attempts** — `result_id`, `attempt_no`, `mark_cm`, `wind`, `outcome` (`valid` | `foul` | `pass`).
- **records** (Phase 6) — `scope` (`meet` | `state` | `national`), `event_definition_id`, `sex`, `age_group`, `result_id`, `ratified_at`.

### Platform
- **notifications** — `user_id`, `kind`, `payload jsonb`, `sent_via` (`email` | `sms`), `sent_at`.
- **audit_log** — `actor_id`, `action`, `table_name`, `row_id`, `diff jsonb`, `at`. Written by triggers on sensitive tables (payments, results, organization_members).

## 4. Row Level Security (summary)

| Table | Public (anon) | Signed-in user | Organization staff | Platform admin |
|---|---|---|---|---|
| competitions, competition_events, age_groups | read when `status <> 'draft'` | same | full on own org's rows | all |
| heats, heat_assignments, results | read when competition is published | same | officials of the org write results | all |
| athletes | read **only** name, state, club, and only when `public_profile` and not a minor (through a `public_athletes` view) | own and managed athletes | read athletes entered in their meets | all |
| entries | read confirmed entries via start-list view (no DOB/phone) | own/managed | org's competitions | all |
| orders, payments | none | own | org's competitions (read only) | all |
| organizations | read verified | same | admins edit own | all |
| audit_log | none | none | none | read |

Helper SQL functions: `is_org_member(org_id, roles[])`, `is_platform_admin()`, both `security definer` with fixed `search_path`.

## 5. Payments flow

1. Client creates an `order` (status `pending`) via an RPC that prices entries server-side (never trust client amounts).
2. Client opens the provider checkout with the order reference.
3. Provider calls the **payment-webhook Edge Function** → verifies signature → verifies the transaction with the provider API → marks `payments` + `orders` paid and `entries` confirmed in one transaction. Idempotent on `provider_reference`.

## 6. Setup steps (become TODO items)

1. Create Supabase project (region closest to Nigeria — currently `eu-west`/`eu-central`; confirm latency).
2. Install the Supabase CLI for migrations; vet it like any dependency.
3. Write migrations in order: enums → reference data + seed → people/orgs → competitions → entries/payments → results → RLS policies → views → triggers.
4. Add `.env.local` from `.env.example` (anon key only in the browser).
5. Enable Auth providers (email first). Set site URL and redirect URLs for edgetime.ng.
6. Storage buckets: `public-media` (banners, logos), `private-docs`.
7. Turn on Realtime for `results` only.
8. Write RLS tests (signed in as each role) before building UI on top.
