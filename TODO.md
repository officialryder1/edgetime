# EdgeTime — TODO / Handoff Log

> Any agent: read `docs/HANDOFF.md` (short summary and next step), then `PROJECT.md`. Work top-down. When you finish or start something, update this file in the same commit.
> Legend: `[x]` done · `[ ]` to do · `[~]` in progress · `[?]` blocked on a human decision

## Current status (update every session)

- **Last updated:** 2026-12-15
- **Current phase:** 1 — Identity & access (database done, UI next). Phase 0 done. Architecture **approved** (`docs/ARCHITECTURE.md`, decisions in §11). Roadmap = ARCHITECTURE.md §8; it supersedes the old phase checklists below (kept for reference, payments now last).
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
  4. [x] Lint (ESLint 9 + eslint-config-next), type-check (TS 6.0.3, strict), unit tests (Vitest 5) in CI via `npm run check`. RLS tests: `supabase/tests/*.sql` (run on DEV via the Supabase connector's execute_sql; each file rolls back).
  5. [x] Hostinger reconfigured to a Node.js app and deployed (build 01a274d9, commit 0320725).
  6. [?] ESLint 9.39.5 is reported deprecated by npm (dev-only, 0 vulns). ESLint 10.16.0 was tried 2026-12-14 and reverted: eslint-plugin-import, eslint-plugin-jsx-a11y and eslint-plugin-react (inside eslint-config-next 16.5.1) do not yet list ESLint 10 as a peer, so installs need forced peer overrides that could break Hostinger's `npm install`. Retry when eslint-config-next ships plugins that accept ESLint 10.
- **Phase 1 — Identity & access (ARCHITECTURE.md §8):**
  1. [x] Migration `20261214000200_auth_rbac_audit` (dev + prod): `profiles` (auto-created on sign-up from `raw_user_meta_data.full_name`), `organizations` (unverified until a platform admin sets `verified_at`; creator becomes `org_admin`), `role_assignments` (role + scope: platform / organization / competition, checked by constraint), helpers in the non-API `private` schema (`is_platform_admin`, `has_org_role`, `is_org_member`, `can_view_profile`), append-only `audit_log` (triggers on all three tables; update/delete/truncate blocked even for the owner). Column-level grants: users can only change `full_name`/`phone` on their own profile.
  2. [x] `20261214000300_fk_indexes` (performance advisor). Security advisors 0 on both projects; dev and prod schema fingerprints identical.
  3. [x] `supabase/tests/001_auth_rbac_audit.sql`: 33 permission tests, all pass on dev.
  4. [x] `lib/supabase/database.types.ts` generated; both clients typed with `Database`. Regenerate after every migration.
  5. [x] **Bootstrap first platform admin** (DONE 2026-12-14: owner account granted, role_assignments c630dbbd, audited) (once, after the owner signs up on edgetime.ng; prod has 0 users as of 2026-12-14): `insert into public.role_assignments (user_id, role) values ('<auth user id>', 'platform_admin');` run in the Supabase SQL editor of the prod project.
  6. [x] Supabase Auth settings (set by owner in dashboard 2026-12-14; custom SMTP: Resend, owner to paste key in dashboard 2026-12-15): site URL `https://edgetime.ng`, redirect URLs (prod + `http://localhost:3000`), email confirmation on, password min length ≥ 10; custom SMTP before launch (free-tier email is rate-limited).
  7. [x] `proxy.ts` (Next 16, formerly middleware): refreshes the session (`getClaims`), sends signed-out visitors from `/account`, `/admin`, `/organizations/new` to `/sign-in?next=…`, signed-in users away from sign-in/up. Fails safe (public pages still load) if Supabase env vars are missing. Pages: `/sign-up`, `/sign-in`, `/forgot-password`, `/reset-password`, `/auth/callback` (PKCE `code` and `token_hash` links), `/account` (edit name/phone, roles, sign out). Server actions validate input (`lib/auth/validation.ts`, no extra dependency), safe `next` redirects, no account-enumeration in sign-up/reset messages. Tested in the browser against dev with a temporary confirmed test user (deleted afterwards).
  7b. [x] **Before pushing auth to production** (owner): Hostinger env vars `NEXT_PUBLIC_SUPABASE_URL=https://qlnecpfnzbxvcvhbtwmb.supabase.co`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<prod publishable key>`, `NEXT_PUBLIC_SITE_URL=https://edgetime.ng` (NEXT_PUBLIC values are baked in at build time, so set them first, then push/rebuild). Set on Hostinger via the connector 2026-12-14 (owner approved).
  8. [x] Account page; `/organizations/new` (register: name, type as radio rows, country + Nigerian-state suggestions; creator becomes org_admin; slug auto-generated with retry); `/organizations/[id]` (facts, verification status, people); `/admin` (verification queue oldest-first, verify / remove verification), `/admin/roles` (grant by email via `admin_find_user`, two-step remove, cannot remove own platform_admin), `/admin/audit` (plain-language entries grouped by day, filters, 50 per page, readable details). Migration `20261214000400_admin_user_lookup` (dev + prod, identical) + `supabase/tests/002_admin_user_lookup.sql` (7 pass). Browser-tested on dev at 1440 and 375 px.
  8c. [ ] Restart the Claude session so the DesignFIT Craft and Design With Claude plugins load as skills (they are installed; this session read their files directly).
  8d. [x] `20261214000500_audit_skip_noop_updates` (stop logging saves that change nothing): owner approved; applied to dev + prod, function definitions identical.
  8e. [x] Desktop sidebar (`components/site/app-sidebar.tsx`, lg and up): account, your organizations (max 6), register, admin group with waiting-verification count, user + sign out. Phones/tablets keep `AppHeader`. Signed-in pages live in the `app/(app)` route group with a shared layout. Fixed a redirect loop when a session cookie outlives its account (`/sign-in?notice=session-ended`, proxy lets it through).
  8f. [x] Landing page rework: public header with Sign in always visible (button) and a phone menu; CTAs now "Register your organization" (`/sign-up?next=/organizations/new`); new sections: timing/review journey (no hardware claims), officials audience, roadmap ("Open now / Being built / After that", no dates), questions. Sign-up carries `next` through the confirmation email. Stale auth cookies are cleared on `/sign-in?notice=session-ended`.
  8b. [x] Invitations: org admins invite by email as a shareable link (copy, WhatsApp, email), cancel invites, remove members (last org admin protected). `/invite/[token]` accepts, carrying the link through sign-up/sign-in. Migration `20261214000600_invitations` on dev + prod (definitions identical); DB tests 20/20 on dev. Invite emails now sent automatically through Resend (2026-12-15); the link stays visible as a fallback.
  9. [~] Competition-scoped role grants: FK on `role_assignments.competition_id` added with the competitions migration; granting `competition_manager` etc. from the UI is still to do.
- **Organizer console (reference: `docs/REFERENCE-ORGANIZER-CONSOLE.md`, owner approved the order 2026-12-14):**
  1. [x] Step 1, competitions: migration `20261215000000_competitions` on dev + prod (owner approved 2026-12-15; schema fingerprints identical, 119 items; DB tests 20/20 on dev). Pages: Competitions section on `/organizations/[id]` (grouped by month, upcoming then past), `/organizations/[id]/competitions/new` (kind, name, level, venue-local start/finish with time zone, venue), `/competitions/[id]` (status with publish / back to draft / cancel / restore, facts in venue time, delete draft), `/competitions/[id]/edit` (adds about and contact). `lib/competitions.ts` converts venue wall-clock time to UTC (unit-tested, incl. daylight saving). Browser-tested on dev at 1440 and 375 px. Dev keeps a test organizer (organizer@devtest.edgetime.ng, password in the session scratchpad only) and "Benin Athletics Club" for the next steps.
  2. [x] Step 2, events and schedule: migrations `20261215000100_events_schedule` (46-event catalogue, age groups, competition events per sex and age group, rounds with venue-time start and Q/q; every new event gets a final) and `20261215000200_tidy_competition_policies` (one select policy per role; `accept_invitation` no longer executable by anon, matching prod) on dev and prod (owner approved 2026-12-15; schema identical apart from dev's pre-existing `service_role` execute grants, 479 items, 46 catalogue events); DB tests 21/21 + 21/21. Pages: `/competitions/[id]/events` (age-group presets or custom, tick events for women/men/mixed relays, remove) and `/competitions/[id]/schedule` (rounds grouped by day in venue time, add heats/semis/final B, time + Q/q per round, remove non-final rounds); tabs Overview / Events / Schedule; Programme summary on the overview; audit log describes competitions, events, rounds, age groups. Unit tests 34/34; browser-tested on dev at 1440 and 375 px. Deployed.
  3. [x] Step 3, athletes, clubs, entries, bib numbers, participants list: migration `20261216000000_athletes_entries` on dev and prod (fingerprints match, apart from the known dev-only `service_role` grant; DB tests `006_athletes_entries.sql` 28/28 on dev). Clubs and athletes belong to an organization and are visible only to its organizers (`private.can_manage_org_athletes`: platform admins, org admins, managers of one of its competitions), because they hold birth dates of minors; nothing is public yet. The database checks each entry: same organization, sex matches, age on 31 December fits the age group (birth date needed for age groups), no individual relay entries. Bibs: one per athlete per competition, `allocate_bibs()` numbers everyone without one by name or club, skipping taken numbers. Pages: `/organizations/[id]/athletes` (list, search, club filter, add athlete, clubs), `/organizations/[id]/athletes/[athleteId]` (edit, entries, delete when no entries), `/competitions/[id]/entries` (per event: enter eligible athletes, entry marks, scratch/restore, remove), `/competitions/[id]/participants` (counts, bib numbering, per-athlete bib, clear all, filters by club and event). Entries and Participants tabs only for managers. Unit tests 45/45; browser-tested on dev at 1440 and 375 px. Later: relay teams, CSV import of athletes, bib sheet/CSV export.
  4. [~] Step 4, start lists and seeding, then results entry. Split in two:
     - [x] 4a start lists and seeding: migration `20261217000000_start_lists` on dev and prod (fingerprints match apart from the known dev-only `service_role` grant) (`heats` with optional lane count, `heat_assignments` entry × heat × position = lane or order; one place per entry per round, deferred unique position so swaps work; guard: entry in the round's event, lane exists). `save_start_list()` replaces a round's list in one transaction, `move_start_list_place()` moves and swaps; both SECURITY INVOKER. Managers only, no anon. DB tests `007_start_lists.sql` 17/17. Seeding in `lib/seeding.ts` (rank by entry mark, unmarked by lot; serpentine across heats; lanes from the middle, by lot or WA-style 3–6 / 7–8 / 1–2; order by lot for non-lane and field), unit-tested. Page `/competitions/[id]/start-lists` (rounds in running order; seed first round; move/swap, take off, add late entries, seed again, clear). Later rounds fill from results (4b). Unit tests 55/55; browser-tested on dev at 1440 and 375 px.
     - [x] 4b results entry: migration `20261218000000_results` on dev and prod (append-only `result_revisions` with `current_results` view; marks as whole numbers, ms / cm / points; statuses ok, DNS, DNF, DQ, NM; heat wind on `heats.wind`, per-athlete wind for jumps; `heat_approvals` with one active approval per heat; two-person rule via `competitions.two_person_approval`, default on; correcting an official heat needs a reason and withdraws the approval; a heat with results locks its start list). `save_heat_results()` SECURITY INVOKER. Results staff = managers, results officials and referees; approvers = managers and referees. DB tests `008_results.sql` 33/33. `lib/results.ts` (parse/format marks, times rounded up to the hundredth, places with ties, Q/q with ties at the cut-off), unit tests 66/66. Page `/competitions/[id]/results` (round rail, per-heat entry, approve, withdraw, change history, approval mode); later rounds seed from official results, and their start lists show each athlete's qualifying mark and Q/q. Browser-tested on dev at 1440 and 375 px.
  5. [x] Step 5, timing files. FinishLynx and TimeTronics Argus done. Argus (`lib/argus.ts`, layout from the client's own sample files of 2026-12-15): start lists download as `argus-start-lists.zip`, one tab-separated `.par` per race named `NNN <race name> [event-round-heat].par` (lines: `bib (lane)` or bib, lane, `Last First  (Club)`, bib; LF), zip written by `lib/zip.ts` (stored, `zlib.crc32`, no dependency); results `.txt` (title line with the race name and wind `+x.x m/s` or `N/A m/s`, then Place/Lane/Time/ID/Name/Information; DNS rows have no place) are turned into the `.lif` shape so matching and saving are shared. The race comes from the `[event-round-heat]` key in the title or file name, so files from other software (e.g. Roster) are refused. Tests `tests/argus.test.ts`; the client's real results files all read cleanly (rows, DNS, `1:05.31`, race without lanes). Earlier notes: ALGE and EagleEye dropped (the client uses Argus and FinishLynx). Migration `20261220000000_timing_numbers` (each competition event gets a permanent `timing_number`, never reused; DB tests `010_timing_numbers.sql` 7/7 on dev). `lib/timing.ts` writes `lynx.evt` / `lynx.ppl` / `lynx.sch` (layouts from the FinishLynx manual, CRLF, quoted fields, 31/63-character limits) and reads `.lif` (header event,round,heat,name, wind in field 5 when readable; lines place,ID,lane,last,first,affiliation,time; DNS/SC → DNS, DNF, DQ/FS → DQ, anything else blocks the file); matching by bib, then lane; lane differences are warnings. Round numbers fixed by kind (heats 1, QF 2, SF 3, final 4, final B 5, qualification 6). Page `/competitions/[id]/timing` (Timing tab, managers): downloads, race numbers, two-step import (check, then save through `save_heat_results`; official heats need a reason and lose their approval). Unit tests 88/88. Browser-tested on dev at 1440 and 375 px. To verify with real meet files before relying on it at a meet: the `.lif` header and wind position.
- **Organizer console on admin.edgetime.ng** (owner approved 2026-12-15, modelled on the client's Roster Athletics console):
  1. [x] Step 1, console shell and address: live on admin.edgetime.ng since 2026-12-15 (Hostinger alias domain, SSL, `CONSOLE_ORIGIN` and `PUBLIC_SITE_ORIGIN` set, Supabase redirect URL added). The public header's Sign in is a menu: Sign in (athletes and coaches, lands on /account) and Organizer login (lands on Browse). Owner still to confirm a real sign-in on the console.
  2. [~] Athlete side, owner approved 2026-12-15: (a) [x] public sign-in, feed and profile, organizers only on admin; (b) [x] onboarding form (first and last name, date of birth, sex, club or school) and terms pop-up (demo text until the client sends theirs), with acceptance stored; (c) [ ] Register button on a competition: pick eligible events, entries arrive pending for the organizer to accept. No fees yet.
  3. [ ] Missing features compared with Roster: round summary across heats (overall ranking with Q/q), personal and season bests on start lists and results, per-competition access (Read / Update / Admin), PDFs and import/export, relay teams, team and individual scoring, event visibility, then registration, check-in and payments.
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
- [x] Live results page: `/results` and `/results/[id]` (see log 26). PDF/CSV exports still to do.
- [ ] PDF/CSV exports of start lists and results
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

- **2026-12-15 (34)** — Athlete onboarding and terms. Migration `20261221000000_athlete_profiles` (on dev; DB tests 011 7/7; on dev it went in as two steps, `athlete_profiles` then `athlete_profiles_revoke_defaults`, the file is the combined result). `/onboarding` (in the `(auth)` group): first and last name (prefilled from the account name), date of birth as day/month/year, Women/Men, optional club or school, then a terms pop-up (`lib/terms.ts`, DEMO text, `TERMS_VERSION`); "I agree" saves details and acceptance together. The athlete pages send anyone without a profile, or with older terms, to `/onboarding`; changing `TERMS_VERSION` asks everyone again. Unit tests 98/98 (`tests/athlete-profile.test.ts`); browser-tested on dev at 1440 and 375 px (saved, landed on the feed; the test row was removed). Applied to prod with owner approval; dev and prod fingerprints identical (46 items).
- **2026-12-15 (33)** — TimeTronics Argus from the client's sample files: start lists as a zip of `.par` files on the Timing tab, Argus `.txt` results through the same check-then-save import as FinishLynx. No database change. Unit tests 94/94; the client's five results files read cleanly; a preview import on dev matched athlete, time and wind (not saved); the zip opens in Windows. Still to confirm at a real meet: Argus reads our `.par` files as written (LF endings, the ID and Information columns) and writes the wind the same way when measured.
- **2026-12-15 (32)** — Athletes on the public site, organizers only on admin (owner's decision after testing the client's Roster site; owner chose: one shared sign-in, organizer accepts athlete entries, demo terms for now, no fees yet). Step 1 of 3, no database change: `lib/hosts.ts` splits console-only paths (account, admin, organizations, competitions, invite), shared paths (sign-in, password pages, auth callback) and public paths (sign-up, `/feed`, `/profile`, everything else). With two addresses the auth cookie is set for the parent domain under the new name `sb-edgetime-auth-token` (everyone signs in once more). The console sign-in ("Organizer login") refuses accounts without any role and signs them out; any role-less session on console pages gets "This account isn't linked to an organizer" (`components/console/not-organizer.tsx`). `/organizations/new` moved to the `(register)` group so new organizers can still register. Public header: Sign in (athletes) and Organizer login (`/organizer-login`). Athlete pages: `/feed` (competitions on now and coming up) and `/profile`. Email links use the address the person is on. Replaces entry 31's welcome page (never pushed). Checked locally: routing on admin.localhost/site.localhost with curl, feed, not-linked page and registration (role check switched off locally); live sign-in refusal and the shared cookie can only be checked on edgetime.ng (Supabase connector was down, so no role-less dev account). Next: step 2 onboarding (name, date of birth, sex, club or school) and the terms pop-up, then step 3 registration.
- **2026-12-15 (31)** — Console welcome for people without a role. Anyone signed in with no role assignment and not EdgeTime staff (athletes, coaches, new sign-ups) gets a plain light header (`components/console/guest-shell.tsx`) instead of the organizer sidebar, and `/competitions` shows a welcome page (`components/console/console-welcome.tsx`): register an organization, ask to be invited, or go to public results and your account. `/competitions/new` and every competition page send them back to it (`lib/competition-access.ts`). Registering an organization makes the creator org_admin at once, so the console appears straight after. Data protection is unchanged (RLS and page checks). Checked at 1440 and 375 px by switching the check off locally (the Supabase connector was down, so no roleless dev user was made). Later: athletes get their own area on the public site with registration.
- **2026-12-15 (30)** — Console live on admin.edgetime.ng: added as an alias of the edgetime.ng website on Hostinger (DNS records created by Hostinger, plus a harmless `www.admin` CNAME), SSL issued, the two settings added by the owner in hPanel, rebuilt. Checked live: public pages stay on edgetime.ng, sign-in and console paths go to admin, admin `/` opens Browse, public paths on admin go back, console sends noindex. Public header Sign in is now a menu (`components/site/sign-in-menu.tsx`) like the client's reference site: Sign in (athletes and coaches) and Organizer login. Checked at 1440 and 375 px.
- **2026-12-15 (29)** — Organizer console, step 1 (owner chose the full console on admin.edgetime.ng after we reviewed the client's Roster Athletics console together). Signed-in pages now sit in a console shell (`components/console/`): night sidebar with Ctrl K search, competition switcher (keeps the section when switching), the current competition's sections, then Competitions (Browse, Create), Overview (athletes and clubs, organizations), Administration (staff only); phone header with a full-screen menu. The last opened competition is remembered in the `et_competition` cookie. New pages `/competitions` (Browse: by season, search, status) and `/competitions/new` (pick the organization). After sign-in people land on `/competitions`. `proxy.ts` serves the console from `CONSOLE_ORIGIN` and public pages from `PUBLIC_SITE_ORIGIN` when set (off by default; console sends `X-Robots-Tag: noindex`); email and invite links use the console address. Tested locally with admin.localhost / site.localhost. No database change. Next: DNS + Hostinger domain + Supabase redirect URLs, then the missing Roster features.

- **2026-12-15 (28)** — Step 5, FinishLynx timing files. Migration `20261220000000_timing_numbers` (dev and prod, owner approved; fingerprints identical, 36 items), DB tests 010 7/7. Timing tab: download lynx.evt/ppl/sch, import .lif files with a preview, then save via `save_heat_results`. Argus waits for the client's sample files. Next: admin.edgetime.ng, modelled on the client's reference console.

- **2026-12-15 (27)** — Home page competitions feed. `components/site/fixtures.tsx` under the hero: On now (night rows with day x of y, linking to `/results/[id]`) and Coming up (next 6, date block, cancelled shown). Data from `lib/fixtures.ts` through a cookie-less anon client `lib/supabase/public.ts`, so `/` stays static and revalidates every 60 s (`export const revalidate = 60`). Date helpers `lib/fixture-dates.ts` (venue time zone), unit tests 74/74. Section hidden when nothing is published. Landing roadmap and FAQ brought up to date (what is open now). No migration. Note: the homepage `age` header now resets every minute, so check deploys with a new route or content instead. Browser-tested at 1440 and 375 px, On now checked by moving the dev competition to today and back.

- **2026-12-15 (26)** — Public results. Migration `20261219000000_public_results` (dev and prod, owner approved; function bodies identical, prod lacks only the known dev-only `service_role` grant): `public_round_heats(round)` and `public_round_progress(competition)`, SECURITY DEFINER, read-only, granted to anon; they return name, club, bib, heat and current result only (no date of birth, authors or correction reasons) and follow `private.can_view_competition` (published + verified, or a draft for its own organization). DB tests `009_public_results.sql` 17/17. `lib/results-board.ts` (heat states start list / provisional / under review / official / official corrected; finishing order; Q at once, q once the round is complete), unit tests 72/72. Public layout `app/(public)` with `PublicHeader`; `/results` lists published competitions (today and coming up, past); `/results/[id]` shows rounds (rail or menu, Live / Official) and each heat as a start list or a night results board (white marks while provisional, amber once official). `LiveRefresh` refreshes every 30 s while visible during the competition days and says when it last updated. Links: Results in the landing header (menu on phones) and a public page link on the competition overview. Browser-tested at 1440 and 375 px, signed out via curl (results shown, no birth dates, unknown id 404), auto-refresh checked by moving the dev competition to today and back.

- **2026-12-15 (25)** — Step 4b, results entry. Migration `20261218000000_results` (dev and prod, owner approved; fingerprints identical), DB tests 008 33/33 and 007 17/17 rerun. Results page with two-person approval, corrections with reasons, history; seeding the next round from official results (`seedFromResults`, `seedRanking`); start lists locked once results exist. `ForgetNotice` clears `?notice=` after it is shown. Browser-tested: validation, save, two-person block, one-person approve, correction without and with reason (approval withdrawn), final seeded from heats (11.381 shown as 11.39 Q), long jump tie and wind at 375 px, locked heats start list. `.claude/launch.json` untracked again and ignored.

- **2026-12-15 (24)** — Email through Resend. Domain `edgetime.ng` added to Resend (EU, sending only, click/open tracking off so auth links are not rewritten) and verified (DKIM `resend._domainkey`, `send` MX + SPF TXT, `rsend` CNAME at Hostinger DNS). `lib/email.ts` (Resend HTTP API, no SDK; `RESEND_API_KEY`, optional `EMAIL_FROM`, default `EdgeTime <no-reply@edgetime.ng>`), `lib/email-templates.ts` (escaped, inline-styled invitation email; tests in `tests/email.test.ts`). `createInvitation` emails the invite and reports `emailed` yes/no/failed; the form says "Send invitation" when email is set up and still shows the link. Without the key nothing changes. Test email delivered. Owner: Supabase prod custom SMTP (smtp.resend.com:465, user `resend`) and `RESEND_API_KEY` in Hostinger env. Suggested DMARC `_dmarc` TXT `v=DMARC1; p=none;`.

- **2026-12-15 (23)** — Step 4a (heats, start lists, seeding) built, tested, migration applied to prod with owner approval, pushed.
- **2026-12-15 (22)** — Organizer console step 3 (athletes, clubs, entries, bibs) built, tested, migration applied to prod with owner approval, pushed.
- **2026-12-15 (21)** — Organizer console step 2 (events and schedule) built and tested on dev; migrations applied to prod (owner approved), deployed.
- **2026-12-15 (20)** — Organizer console step 1: competitions (create, edit, publish, cancel, delete draft) with venue time zones. Migration on dev + prod (owner approved), deployed.
- **2026-12-14 (19)** — Reviewed the client's Roster Athletics organizer console (read-only, owner signed in). Findings and proposed build order in `docs/REFERENCE-ORGANIZER-CONSOLE.md`. Key point: their "admin" is the organizer console for organization staff, with per-competition sharing; awaiting owner's go-ahead on the order.
- **2026-12-14 (18)** — Invitations shipped end to end (tested on dev in the browser: invite, sign in via link, accept, single use, remove; audit entries readable). Note: non-admin members see only themselves under People (RLS); consider a members-can-see-members policy later. Supabase advisor: leaked-password protection is off (dashboard setting, owner's call).
- **2026-12-14 (17)** — Landing page rework (mobile nav, visible Sign in, more honest content). Invitations DB layer on dev (tests pass); UI next, then prod migration.
- **2026-12-14 (16)** — Owner approved audit no-op fix on prod. Added desktop sidebar with icons (Lucide, 20px, stroke 1.75) and moved signed-in pages to `app/(app)`. Fixed stale-session redirect loop. Next: item 8b (org admins invite people).
- **2026-12-14 (15)** — Design process now: frontend-design + DesignFIT Craft + anti-slop (see docs/DESIGN.md "Signed-in screens"). Built organization registration, organization page, admin (verification queue, roles, audit log). Security advisor WARN `authenticated_security_definer_function_executable` on `admin_find_user` / `admin_user_emails` is ACCEPTED: both raise 42501 unless `private.is_platform_admin()` (tested). Next: item 8b, then Phase 2.
- **2026-12-14 (14)** — Show/hide password toggle added (components/ui/password-field.tsx, live). Owner signed up and confirmed on prod; granted platform_admin (item 5). Next: organization registration (/organizations/new), platform-admin screen (verify orgs, grant roles), audit log viewer.
- **2026-12-14 (13)** — Owner set Supabase Auth URL settings in the dashboard (item 6). Hostinger's auto-build of 5a717f9 failed at "clone repository" (transient); rebuilt via API, now live: /sign-in serves, /account redirects to sign-in. Next: owner signs up on edgetime.ng, then run item 5 (platform_admin grant) on PROD.
- **2026-12-14 (12)** — Auth UI + session proxy + account page built and browser-tested on dev. Committed but NOT pushed: production needs Hostinger env vars and Supabase Auth URL settings first (items 6, 7b). Then push, owner signs up, run item 5.

- **2026-12-14 (11)** — Phase 1 database: profiles, organizations, scoped role assignments, permission helpers, append-only audit log; applied to dev, 33/33 permission tests pass, then applied to prod; advisors clean; types generated. Next: auth settings + sign-up/sign-in pages + session proxy, then org/admin screens. Owner must bootstrap the first platform admin (item 5).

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
