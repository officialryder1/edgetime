# EdgeTime — TODO / Handoff Log

> Any agent: read `PROJECT.md` first. Work top-down. When you finish or start something, update this file in the same commit.
> Legend: `[x]` done · `[ ]` to do · `[~]` in progress · `[?]` blocked on a human decision

## Current status (update every session)

- **Last updated:** 2026-12-14
- **Current phase:** 0 — Foundation. Architecture **approved** (`docs/ARCHITECTURE.md`, decisions in §11). Roadmap = ARCHITECTURE.md §8; it supersedes the old phase checklists below (kept for reference, payments now last).
- **Decisions:** host app on Hostinger (Node.js), vendor camera API (adapter can run cloud-side), two-person approval default on, Supabase Frankfurt, TypeScript, payments last.
- **Next action (Phase 0):**
  1. Confirm Hostinger plan supports Node.js apps (and background workers / cron) and fix the stuck deploy.
  2. [x] Convert project to TypeScript; remove `output: 'export'`; `start` = `next start` (done 2026-12-14).
  3. [x] Supabase connected: project `qlnecpfnzbxvcvhbtwmb` (org "EdgeTime", free plan, eu-central-1 Frankfurt, Postgres 17). App uses the publishable key (`.env.local`, git-ignored). Migrations live in `supabase/migrations/` and are applied through the Supabase connector (no Docker locally, so no local Supabase).
     - Migration `20261214000000_harden_rls_auto_enable` applied: keeps the `ensure_rls` event trigger (auto-enables RLS on new public tables) but revokes API access to its function. Security advisors: 0 findings.
  3b. [x] Two projects (owner delegated the choice; $0/month each):
     - **production:** `qlnecpfnzbxvcvhbtwmb` — only touched deliberately; its values go in Hostinger env vars.
     - **development:** `sdmoktbvviqkriynpelz` (`edgetime-dev`, Frankfurt) — local `.env.local` points here; RLS tests and experiments run here.
     - **Migration workflow:** write SQL in `supabase/migrations/<timestamp>_<name>.sql` → apply to dev → test → apply the same SQL to prod. Every migration must run cleanly on an empty project. Applied versions in Supabase get their own timestamps; names and order must match the repo.
  3c. [ ] Hostinger env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) when the first page uses Supabase; needs a rebuild after setting.
  4. [~] Lint (ESLint 9 + eslint-config-next), type-check (TS 6.0.3, strict), unit tests (Vitest 5) added and in CI via `npm run check`. RLS test harness still to do (needs Supabase).
  5. [x] Hostinger reconfigured to a Node.js app and deployed (build 01a274d9, commit 0320725).
  6. [?] ESLint 9.39.5 is reported deprecated by npm (dev-only, 0 vulns). ESLint 10.16.0 was tried 2026-12-14 and reverted: eslint-plugin-import, eslint-plugin-jsx-a11y and eslint-plugin-react (inside eslint-config-next 16.5.1) do not yet list ESLint 10 as a peer, so installs need forced peer overrides that could break Hostinger's `npm install`. Retry when eslint-config-next ships plugins that accept ESLint 10.
- **Deploy:** RESOLVED 2026-12-14. edgetime.ng runs as a Node.js app (Hostinger settings: Node 24, app type `next`, output `.next`, `npm run build`; Git auto-deploy on push to `main`). Hostinger detects Next.js standalone output and restarts the server. The Hostinger connector is available for logs/settings.

## Done

- [x] Landing page (hero, "what EdgeTime does", early-access email CTA)
- [x] Upgrade from Vite to Next.js 16.5.1 (App Router, static export to `out/`)
- [x] Dependencies pinned exactly; `npm audit` = 0 vulnerabilities; lockfile committed
- [x] CI security-audit workflow passing on `main`; Dependabot enabled
- [x] Pushed to GitHub `main`
- [x] `PROJECT.md` and `TODO.md` created
- [x] Stack chosen: Next.js + Supabase + shadcn/ui
- [x] Installed (exact versions, 7-day-old minimum, 0 vulns): tailwindcss/@tailwindcss/postcss 4.3.5, tw-animate-css 1.4.0, radix-ui 1.8.3, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.3, lucide-react 1.88.0, @supabase/supabase-js 2.120.0, @supabase/ssr 0.12.7
- [x] shadcn configured by hand (`components.json`, `lib/utils.js`, `components/ui/button.jsx`); add further components by copying from ui.shadcn.com rather than running the CLI
- [x] Supabase clients scaffolded (`lib/supabase/client.js`, `lib/supabase/server.js`), `.env.example`
- [x] Design direction written (`docs/DESIGN.md`) using the frontend-design skill; homepage redesigned (results-board hero, Barlow type, tartan/infield/board/amber/chalk tokens)
- [x] Database & backend plan written (`docs/DATABASE.md`)
- [x] Company logo applied; brand colours and type aligned to it
- [x] TypeScript (strict) + server runtime + ESLint + Vitest + security headers; `npm run check` in CI

## Phase 0 — Foundation & decisions

- [x] Hostinger deploy serves the Next.js server build
- [?] Owner answers PROJECT.md §8 open questions
- [?] Decide hosting: stay static + Supabase, or Next.js server (recommended) — see docs/DATABASE.md §1
- [?] Choose hosting for app + database; confirm budget
- [ ] Create Supabase project; install + vet Supabase CLI; write migrations per docs/DATABASE.md §6
- [ ] RLS policy tests per role before any UI uses the data
- [ ] Choose validation library (vet for safety)
- [ ] Create `.env.example`, config handling, secrets policy
- [ ] Set up local dev DB (Docker or hosted dev) and seed script
- [ ] Add lint + format + test tooling; add them to CI
- [~] Design system: tokens + Button done; add Input, Select, Tabs, Table, Dialog, Badge as needed (docs/DESIGN.md)
- [x] Data model draft — docs/DATABASE.md §3
- [ ] Define URL structure (`/competitions`, `/competitions/[id]`, `/athletes/[id]`, `/organizer/...`)
- [ ] Decide analytics (privacy-respecting) and error monitoring

## Phase 1 — Public site (read-only)

- [ ] Competitions list page: search, state/zone, date range, registration status, "highlights", pagination
- [ ] Competition detail page with tabs: Registration, About, Events, Search, Schedule/Start lists, Participants, Results
- [ ] Time display toggle: my time (WAT) vs venue time
- [ ] Seed realistic sample data (Nigerian venues, states, agencies)
- [ ] SEO: metadata, Open Graph, sitemap, robots; shareable links for WhatsApp
- [ ] Responsive + accessibility pass; Lighthouse mobile target ≥ 90
- [ ] Cookie/privacy notice and Privacy Policy / Terms pages (NDPA-aligned)

## Phase 2 — Accounts & organizations

- [ ] Sign-up / login / password reset (email; consider phone OTP)
- [ ] Roles and permissions (athlete, organizer, official, agency admin, platform admin)
- [ ] Agency (organization) onboarding + staff invites + verification by platform admin
- [ ] Athlete profile (DOB, state, club, institution) with minor/parental-consent flow
- [ ] Account settings, data export and deletion request (NDPA)
- [ ] Audit log for sensitive actions

## Phase 3 — Organizer console

- [ ] Create/edit/publish competition (dates, venue, state/LGA, deadline, banner)
- [ ] Event catalogue (track, field, relays) and age/gender groups; entry standards optional
- [ ] Fees per event / per athlete; registration open/close windows; entry caps
- [ ] Participant management: approve, edit, withdraw, export
- [ ] Draft/preview/publish workflow; duplicate a past competition

## Phase 4 — Registration & payments

- [ ] Athlete/coach/club entry flow (individual and bulk by club)
- [ ] NGN payments (Paystack/Flutterwave) with verified webhooks, idempotency, receipts
- [ ] Bank-transfer fallback with manual confirmation
- [ ] Withdrawals/refunds policy and implementation
- [ ] Email/SMS/WhatsApp-link confirmations and reminders
- [ ] Settlement/reporting for agencies (revenue, fees, payouts)

## Phase 5 — Start lists, seeding & results

- [ ] Seeding: heats and lanes from entry marks; manual override
- [ ] Schedule builder and public schedule view; publish changes with notifications
- [ ] Mobile-first result entry for officials (track times, field attempts, DNS/DNF/DQ), offline queue + sync
- [ ] Live results page (auto-refresh/SSE), final results, PDF/CSV exports
- [ ] Combined events scoring (decathlon/heptathlon) — may move later

## Phase 6 — Records, rankings & athlete history

- [ ] Athlete public pages and results history; personal bests
- [ ] Records (meet, state, national) with approval workflow
- [ ] Season rankings and leaderboards

## Phase 7 — Scale, hardening & growth

- [ ] Security review (authz, rate limiting, input validation, dependency audit, headers/CSP)
- [ ] Backups, monitoring, uptime alerts, runbook
- [ ] Performance and caching; load test on a results day
- [ ] PWA/offline for officials; public API; timing-hardware import
- [ ] Multi-sport support; multi-language (Hausa/Yoruba/Igbo)

## Handoff log (append newest at top)

- **2026-12-14 (10)** — Supabase setup: connected existing empty Frankfurt project, switched env to publishable key, first migration (RLS auto-enable hardening) applied and verified. Then created `edgetime-dev` (Frankfurt) for development/tests; added migration `20261214000100_ensure_rls_event_trigger` so both projects have the RLS safety net; both verified identical. Next: Phase 1 schema (profiles, scoped roles, audit log) + RLS tests on dev.

- **2026-12-14 (9)** — Deploy of 26d9a81 failed at Hostinger's clone step (repo public, commit on main: transient Hostinger-side failure, no code issue). Redeployed by pushing this commit. ESLint 10 attempt reverted (see Phase 0 item 6).

- **2026-12-14 (8)** — Hostinger connector installed. Build settings changed (vite/Node 22/out → next/Node 24/.next) and TypeScript commits pushed; deploy completed, Next.js server running, security headers live. Old-design reports earlier were browser cache: the new design had been live since 13:42.

- **2026-12-14 (7)** — Phase 0 started. Converted to TypeScript (strict, `noUncheckedIndexedAccess`), removed static export (`next start`), added security headers, `lib/env.ts`, ESLint/Vitest, `npm run check` in CI. Verified: check passes, build passes, `next start` serves page/logo/icon with headers. Not pushed: Hostinger must switch to a Node.js app first or the deploy will fail.

- **2026-12-14 (6)** — Architecture approved with decisions recorded in ARCHITECTURE.md §11. Next: Phase 0.

- **2026-12-14 (5)** — Owner supplied the full brief (camera/VAR integration first, TypeScript, Supabase, RBAC, review/approval, public results). Wrote `docs/ARCHITECTURE.md`: Bridge + canonical contract + append-only ingest + matching + approval + revisions, schema additions, scoped roles, security risks, 10-phase roadmap. Waiting for approval. Hostinger still serving old Vite build (deploy log needed).

- **2026-12-14 (4)** — Hostinger build failed: Turbopack's PostCSS child process could not open a loopback connection (ECONNREFUSED 127.0.0.1) in Hostinger's build sandbox. Fixed by building with webpack (`next build --webpack` in package.json). The `experimental.turbopackPluginRuntimeStrategy: 'workerThreads'` alternative was not used because Next falls back to child processes on Node >= 24.13.1. Keep `--webpack` unless Hostinger allows loopback connections.

- **2026-12-14 (3)** — Applied the company logo (horse + stopwatch, sprint blue). Rebranded tokens to blue/night/amber, italic Barlow headlines, logo files in `public/brand/`, favicon `app/icon.png`. Reduced Nigeria emphasis: positioning is Nigeria-first, international-ready (PROJECT.md, DESIGN.md, DATABASE.md updated: countries/regions, currency per competition).

- **2026-12-14 (2)** — Owner chose Next.js + Supabase + shadcn. Installed vetted deps, scaffolded shadcn + Supabase, redesigned homepage with the frontend-design skill process (docs/DESIGN.md), wrote DB plan (docs/DATABASE.md). Site is still a static export. Homepage verified in browser at desktop and mobile; build + audit clean.

- **2026-12-14** — Migrated to Next.js, pinned deps, 0 vulns, pushed. Created PROJECT.md and TODO.md. Reference site reviewed: public competitions list with filters; detail page with tabs Registration / About / Events / Search / Schedule-Start lists / Participants. Live deploy not yet confirmed on Next.js (see Known issue). Nothing in Phase 0 beyond the list above has been started.
