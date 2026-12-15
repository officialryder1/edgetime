# EdgeTime — Project Brief

> Read this first, then `docs/ARCHITECTURE.md` (system design, primary objective: camera/VAR timing integration), then `TODO.md` (the live task list and handoff log). Keep both files updated as you work.

## 1. What we are building

**EdgeTime** is a meet-management and results platform for **Nigerian sporting agencies**
(federations, state sports councils, school/university sports bodies, clubs and private meet organizers).
It starts with **track & field (athletics)** and is designed so other sports can be added later.

**Positioning:** a Nigerian company and Nigeria-first launch, but built to be used **internationally** later. Design data and copy for multiple countries and currencies (country field everywhere, currency per competition, time zones), and keep marketing copy from framing the product as Nigeria-only.

Reference product (for scope and UX, not to copy branding or code): https://meets.rosterathletics.com/public/competitions

The reference offers: a public **competitions listing** (search, country, date range, registration status, "highlights"),
and a per-competition page with **date/time (my time vs venue time), registration deadline, location, organizer**, and tabs for
**Registration, About, Events, Search, Schedule / Start lists, Participants**, plus a **Log in** for organizers/athletes.
EdgeTime delivers the same core loop, localized for Nigeria.

## 2. Users

| Role | Needs |
|---|---|
| **Public / fans** | Browse upcoming and past competitions, see schedules, start lists, live and final results, athlete pages. No login. |
| **Athlete / coach / club** | Create profile, register for events, pay entry fees, see start lists, get notified, view personal results history. |
| **Meet organizer** (agency staff) | Create a competition, define events and age groups, open/close registration, collect fees, seed heats, publish schedule. |
| **Officials / timekeepers** | Enter results on the day (track times, field marks, DNS/DNF/DQ), preferably from a phone, even with poor connectivity. |
| **Agency admin** | Manage the organization, its staff accounts, branding, reports and approvals. |
| **Platform admin** (EdgeTime team) | Manage agencies, support, moderation, platform settings. |

## 3. Launch-market (Nigeria) requirements — built so other countries can be added

- **Payments in NGN** via a local provider (Paystack or Flutterwave; decision pending), plus bank transfer with manual confirmation as a fallback. Fee splitting/settlement to the agency.
- **Mobile-first, low-bandwidth** UI; most users are on phones. Result entry must tolerate flaky connections (queue and sync).
- **Time zone** is WAT (UTC+1) by default; still show venue time for travelling athletes.
- **Geography:** 36 states + FCT, LGAs, and the six geopolitical zones as first-class filters (replaces the reference site's "Country" filter).
- **Identity/eligibility:** athlete state of origin/representation, club, school/institution, date of birth for age-group eligibility; ID verification hooks (NIN is sensitive: only collect if legally justified and then store minimally).
- **Federation structure:** support national federation, state associations, clubs; sanctioned-meet flag; records (national, state, meet).
- **Compliance:** Nigeria Data Protection Act (NDPA) 2023: consent, minimal data, deletion/export on request. Many athletes are **minors**: parental consent, restricted public display of personal data.
- **Notifications:** email through Resend (domain `edgetime.ng`; auth emails via Supabase custom SMTP, app emails via `lib/email.ts`); SMS and WhatsApp-friendly sharing alongside it (SMS provider TBD).
- **Languages:** English first; keep strings externalizable for Hausa/Yoruba/Igbo later.

## 4. Core features (MVP scope = Phases 1–5)

1. Public competitions list with filters (search, state/zone, date range, registration status, sport).
2. Competition detail: date/time, deadline, location, organizer, About, Events, Schedule / Start lists, Participants, Results.
3. Accounts and roles (athlete, organizer, official, admin) with organization (agency) membership.
4. Organizer console: create/edit competition, events, age groups, entry fees, registration windows, publish.
5. Athlete registration and payment, entry limits, deadlines, entry confirmation.
6. Start lists, heat/lane seeding from entry marks, schedule builder.
7. Result entry (track, field, combined events later), publishing, live updates, athlete and event result pages. *Entry, approval (two-person by default), corrections with history and seeding later rounds from results are built (step 4b); public results pages with live refresh are built too (`/results`), and the home page lists competitions on now and coming up. FinishLynx and TimeTronics Argus timing files are built (start lists out, results in with a preview). Signed-in work happens in the organizer console, modelled on the client's Roster Athletics console and meant for admin.edgetime.ng. Exports are next.*
8. Notifications and exports (CSV/PDF start lists and results).

Post-MVP: records and rankings, multi-sport, officials management, ticketing/spectators, API for timing hardware (photo-finish import), mobile app/PWA with offline.

## 5. Phases

| # | Phase | Outcome |
|---|---|---|
| 0 | **Foundation & decisions** | Architecture, hosting, database, auth, design system chosen and set up; CI green; deploy pipeline working. |
| 1 | **Public site (read-only)** | Competitions list + detail pages with real data model (seed data), search/filters, responsive, SEO. |
| 2 | **Accounts & organizations** | Sign-up/login, roles, agency (organization) onboarding and staff invites, athlete profiles. |
| 3 | **Organizer console** | Create/publish competitions, events, age groups, fees, registration windows; participant management. |
| 4 | **Registration & payments** | Athlete entries, NGN payments + webhooks, receipts, refunds/withdrawals, entry confirmation, notifications. |
| 5 | **Start lists, seeding & results** | Seeding/heats, schedule builder, result entry (mobile, offline-tolerant), publishing, live results, exports. |
| 6 | **Records, rankings & athlete history** | Personal bests, meet/state/national records, season rankings, athlete public pages. |
| 7 | **Scale, hardening & growth** | Performance, security review, backups/monitoring, admin tooling, PWA/offline, API/integrations, multi-sport. |

Each phase ends with: working deployed increment, passing CI (including `npm audit`), updated docs, and `TODO.md` updated.

## 6. Technical context (current state)

- **Chosen stack:** Next.js + **Supabase** (Postgres, Auth, Storage, Realtime, Edge Functions) + **shadcn/ui** on Tailwind v4. See `docs/DATABASE.md` and `docs/DESIGN.md`.
- **Images and flags (2026-12-15):** competition banners in the public Supabase Storage bucket `competition-banners`, served through next/image; country flags are SVG files in `public/flags` copied from flag-icons 7.6.0 (MIT), not a package. Coaches, parents and schools enter their own athletes from `/my-athletes` (see `docs/HANDOFF.md`).
- **Stack today:** Next.js 16.5.1 (App Router, JavaScript), React 19.3.1, exact-pinned dependencies, **static export** (`output: 'export'` in `next.config.mjs`) producing `out/`.
- **Repo:** https://github.com/officialryder1/edgetime (branch `main`). CI: `.github/workflows/security-audit.yml` runs `npm ci`, `npm audit --audit-level=moderate`, `npm run build` on push, PR and daily. Dependabot is enabled.
- **Live site:** https://edgetime.ng (Hostinger). Currently a one-page marketing landing page.
- **Important architectural constraint:** a static export has **no server, database or API routes**. The platform needs a backend (database, auth, payments webhooks, live results). Phase 0 must decide between:
  - **A.** Move to a Next.js server deployment (Node host/VPS or Hostinger Node.js hosting) with Postgres; remove `output: 'export'`.
  - **B.** Keep the static marketing site on Hostinger and build the app separately (own subdomain, e.g. `app.edgetime.ng`) on a platform that runs Node + Postgres.
  - Recommendation to evaluate: **B or A with Postgres + a typed ORM (e.g. Prisma or Drizzle) and a proven auth library**; avoid rolling our own auth or payments.

## 7. Engineering rules

- **Dependency safety is a hard requirement.** Before adding any package: check it is maintained, widely used, and has no known advisories; prefer fewer dependencies; pin exact versions; run `npm audit` (must report 0 vulnerabilities at moderate+ before merge/deploy); install with `--ignore-scripts` unless a script is truly required and reviewed. Commit `package-lock.json`.
- **Supply-chain cooldown:** do not install a package version published less than 7 days ago.
- Never commit secrets. Use environment variables; document them in `.env.example`.
- Protect personal data (minors, phone numbers, DOB). Collect the minimum; display the minimum.
- Mobile-first, accessible (WCAG AA), fast on slow networks.
- Keep changes small and committed with clear messages; keep `TODO.md` current.
- Generated/ignored: `.next/`, `out/`, `node_modules/`, `_old-vite/` (legacy Vite files kept locally only; safe to delete).

## 8. Open questions (need the owner's decision)

1. Which sporting agency/agencies are the first customers (federation, state council, schools)? Any sanctioning requirements from them?
2. Business model: per-entry fee cut, subscription per agency, or free pilot?
3. Payment provider (Paystack vs Flutterwave) and who holds the settlement account.
4. Hosting/budget: Hostinger only, or a VPS/cloud for the app + database?
5. Athletics only for launch, or other sports from day one?
6. Branding: logo, colors, name usage (the landing page currently uses a dark theme and the hero image `public/hero-track.jpg`).
7. Contact email on the landing page is `premauxedgetime@gmail.com`; confirm or replace with a domain address.
