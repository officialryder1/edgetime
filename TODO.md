# EdgeTime — TODO / Handoff Log

> Any agent: read `PROJECT.md` first. Work top-down. When you finish or start something, update this file in the same commit.
> Legend: `[x]` done · `[ ]` to do · `[~]` in progress · `[?]` blocked on a human decision

## Current status (update every session)

- **Last updated:** 2026-12-14
- **Current phase:** 0 — Foundation & decisions (not yet started beyond the items marked done)
- **Next action:** get answers to the open questions in PROJECT.md §8, then decide the backend architecture (PROJECT.md §6).
- **Known issue:** after the Next.js migration, edgetime.ng still appeared to serve the old Vite files (`assets/index-*.js`) even after a redeploy at 12:48 GMT on 2026-12-14. Hostinger's build was reported building Vite output, i.e. possibly an old commit or cached build/settings. Verify on the live site that HTML references `/_next/static/...`. Hostinger Output Directory must be `out`. Latest `main` must be what is deployed.

## Done

- [x] Landing page (hero, "what EdgeTime does", early-access email CTA)
- [x] Upgrade from Vite to Next.js 16.5.1 (App Router, static export to `out/`)
- [x] Dependencies pinned exactly; `npm audit` = 0 vulnerabilities; lockfile committed
- [x] CI security-audit workflow passing on `main`; Dependabot enabled
- [x] Pushed to GitHub `main`
- [x] `PROJECT.md` and `TODO.md` created

## Phase 0 — Foundation & decisions

- [ ] Fix/verify Hostinger deploy serves the Next.js build (see Known issue)
- [?] Owner answers PROJECT.md §8 open questions
- [?] Decide architecture: A (Next.js server + Postgres) vs B (static marketing + separate app on subdomain)
- [?] Choose hosting for app + database; confirm budget
- [ ] Choose ORM/migrations, auth library, validation library (vet each for safety per PROJECT.md §7)
- [ ] Create `.env.example`, config handling, secrets policy
- [ ] Set up local dev DB (Docker or hosted dev) and seed script
- [ ] Add lint + format + test tooling; add them to CI
- [ ] Design system: tokens (colors, type, spacing), base components, dark theme consistent with landing page
- [ ] Data model draft (ERD): Organization, User, Role, AthleteProfile, Club, Competition, Event, AgeGroup, Entry, Payment, Heat, Result, Record, Notification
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

- **2026-12-14** — Migrated to Next.js, pinned deps, 0 vulns, pushed. Created PROJECT.md and TODO.md. Reference site reviewed: public competitions list with filters; detail page with tabs Registration / About / Events / Search / Schedule-Start lists / Participants. Live deploy not yet confirmed on Next.js (see Known issue). Nothing in Phase 0 beyond the list above has been started.
