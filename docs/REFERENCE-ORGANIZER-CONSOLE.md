# Reference: the client's Roster Athletics organizer console (reviewed 2026-12-14)

The client shared their account on `admin.rosterathletics.com` (the reference product named in `PROJECT.md`).
It was reviewed read-only: nothing was saved, created or downloaded. Use it to learn **scope and workflow**,
not layout, wording or branding: EdgeTime keeps its own design (`docs/DESIGN.md`).
No athlete personal data is copied here on purpose.

## What "admin" means there

`admin.rosterathletics.com` is the **organizer console**, not a platform-staff area. One login belongs to an
organization (the client's is named "EdgeTime", with a switcher for accounts in several organizations).
Access is then shared **per competition**: named users get Read, Update or Admin, and an organization can be
given access too. The public site (`meets.rosterathletics.com`) is separate; the same account works on both.

For EdgeTime this maps to: platform admin (our `/admin`, EdgeTime staff) **plus** an organizer console for each
organization's staff, using the one login we already have.

## Sections

### Organization settings (account menu, "My organization")
- Details: name, display name, logo, banner, address, country, company registration number.
- Payment options: currency (NGN), sales tax (7.5%), platform fee %, debit fee %, fee cap, payment account setup.
- Emailing, Marketing.

### Competitions
- **Browse**: competitions grouped by month; filters for search, season, status, date range.
- **Create**: first choose a profile, *Track & Field* (everything) or *Road race* (XC, road, fell, trail, with simpler setup).
- **Details**:
  - **Basics**:
    - name, plus alternative names used only for search
    - status
    - type (national, regional and others)
    - how athlete names are shown
    - start and end in local time
    - team competitions on/off
    - public link
    - registration on/off
    - check-in on/off
    - about text
    - image
  - **Contact and location**:
    - contact email and phone
    - venue address
    - country
    - **time zone**
  - **Country options**:
    - age groups and implements per country (Nigeria available)
    - default age group
    - age-group and licence verification
    - automatic age-group assignment
  - **Affiliations and visibility**:
    - which affiliations show beside athletes (club, sponsor, university, military)
    - live video stream URL
    - birthday visibility
    - feed on/off
    - search visibility
    - how scratched athletes are shown
    - out-of-competition entries
  - **Timing**:
    - export files for **FinishLynx, ALGE, EagleEye, TimeTronics** (language, which participants and events, description format)
    - **RACE RESULT** integration
  - **Sponsor block**, statistics.
  - **Actions**:
    - use as template
    - **Permissions** (per-competition sharing)
    - generate PDF
    - import/export
    - **Agent config** (download a configuration file for a timing agent run at the venue)
- **Feed**: post updates and notify followers.
- **Events**: tick events from a catalogue, per gender:
  - **Sprint**: regular, hurdles, track relays.
  - **Distance**: track, steeplechase, race walk, road, cross country, trail, fell, relays.
  - **Other**: jumps, throws, combined events, generic.
- **Schedule**:
  - each event round (heat, semifinal, final, final A/B) with gender, age group, date and time
  - advancement rules: Q by place, q by time
  - PDF
- **Event visibility**: show or hide events and their times publicly.
- **Initial records**: records per event and age group, shown during the meet.
- **BIB allocation**: filter and sort participants, auto-number bibs from a starting number, CSV and PDF.
- **Start lists**:
  - per round and group: order or lane, athlete (club, age group, nationality), out-of-competition flag, notes, bib, team
  - initial personal best and season best
  - add athletes; **Seed**
- **Results**:
  - per round: rank, lane, bib, age group, place in group, group, advancement (Q/q), result, record, wind
  - status **Finished**, with "last change" and "marked finished" timestamps
- **Team competitions / Team results / Individual scoring**: points-based team and individual standings.
- **Participants overview**: every entry with sorting and filters (event, club, country, age group, gender).
- **Jobs**: refresh or clear initial personal and season bests from verified records.

### Registries (shared across the whole platform)
Athletes, relay teams, clubs/schools, teams, country codes; reference tables for **combined-event points** and
**masters age-grading factors**; RACE RESULT devices.

### Administration
Payments overview: payment records filtered by competition and date range.

## What this means for EdgeTime (proposed order, for the owner to confirm)

1. **Organizer console shell** for organization staff (org admin, managers), separate from platform admin: pick an organization, then its competitions.
2. **Competitions**: create (track and field or road race), details (dates in local time with time zone, venue, status, registration window, visibility), browse.
3. **Events and schedule**: event catalogue per gender and age group; rounds (heats, semis, finals) with Q/q advancement.
4. **Athletes, clubs and entries**: registry, entries, bib allocation, participants overview.
5. **Start lists and seeding**, then **results entry** with finished status, wind, records. This connects to the timing pipeline in `docs/ARCHITECTURE.md`.
6. **Timing exports and imports** (FinishLynx/ALGE/EagleEye/TimeTronics formats are a concrete, low-risk first integration, before the camera vendor's API is known).
7. Later: team scoring, points tables, feed/notifications, PDFs, payments (last phase, per `ARCHITECTURE.md`).

## Second scan, 2026-12-25 (read-only): what EdgeTime still lacks

Details, Events, Schedule and Results already follow Roster (TODO.md 108 to 115). Proposed order, for the owner to confirm:

1. **Start lists page, Roster's way.** Race tree with ticks and day filter at the left (same as our Results list); one table per heat
   or for all heats: tick boxes, order or DNS, lane, athlete, notes, heat, bib, PB, SB and seeding result, all typed in place;
   Add athletes, Seed, and a menu (registration entry, summary sort, PDF, scoreboard, event visibility). Row menu: contact details, remove.
   Ours has seeding, moving, adding and one entry mark, but no table to type in and no separate PB / SB.
2. **Registration setup.** (Built, TODO.md 123, except emails and the PDF; on Details since TODO.md 126.) Per event and age group: maximum athletes, qualification standard, open or closed (price and refund are payments).
   For the meet: ask for PB / SB / seeding result, accept everyone automatically, who gets an email about registrations, information PDF.
3. **Registrations in one table** (Management - events): every request with club, qualification mark, order, approval, message; search, filter,
   tick many, CSV. **Built (TODO.md 124)** without order and message; on Entries since TODO.md 126.
4. **Check-in extras.** Opening time and deadline per event, view by event or by athlete, sort by start time or deadline, filter by club and day. **Built (TODO.md 125).**
5. **Email the registered athletes** (all, or approved only). Roster forwards mail from the organizer; service messages only. **Built (TODO.md 160).**
6. **Smaller:** hide only the time of an event; bibs by a second and third sort; participants list with PB / SB and multi-sort;
   questions on the registration form.
7. **World Athletics combined-event points** (decathlon, heptathlon): needs results inside a combined event first.

Payments only (on hold): prices, refunds, competition fee, products and add-ons, discounts, payments overview.
Skip: country codes, age grading, RACE RESULT devices (needs their hardware).
