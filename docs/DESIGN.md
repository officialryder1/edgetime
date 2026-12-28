# EdgeTime — Design Direction

Built with the `frontend-design` skill process (plan → review → build → critique).

## Subject, audience, job

- **Subject:** a meet-management and live-results platform for Nigerian athletics.
- **Primary audience for the homepage:** meet organizers at federations, state sports councils and schools. Secondary: athletes, coaches and fans.
- **Primary job:** make an organizer believe EdgeTime runs a real meet end to end, then get them to request early access.

## Vernacular we borrow (not generic SaaS)

The track and its timing: lanes and lane numbers, the tartan track surface, white lane lines,
the stadium results board with its amber digits, heat sheets and start lists. The most characteristic
moment of a meet is **the results board filling in after a race**, so that is the hero.

## Brand (from the company logo, 2026-12-14)

Logo: a galloping horse bursting through a stopwatch, with speed streaks, and a heavy italic EDGETIME wordmark, all in one sprint blue.
Files in `public/brand/`: `edgetime-lockup-{blue,white}.png` (mark + wordmark), `edgetime-mark-{blue,white}.png` (mark only). Favicon: `app/icon.png`.
Use the white versions on `night` or `sprint-deep` backgrounds. Do not recolour, stretch or add effects to the logo.

## Tokens

| Name | Hex | Role |
|---|---|---|
| Sprint | `#009BFF` | Logo blue. Logo, wordmark, thin accent rules, large display only (fails AA as text on white). |
| Sprint deep | `#0068B8` | Primary buttons, links, the "how it works" band. AA with white text. |
| Night | `#0C1E30` | Results board, dark CTA band, body text. Blue-tinted, not neutral black. |
| Amber | `#F4B41A` | Timing digits on the results board only — the one bold accent (stopwatch LED). |
| Ice | `#E6F4FF` | Light blue section background. |
| Chalk | `#F6F8FA` | Page background. |

**Type:** Barlow superfamily.
- *Barlow* 800/700 **italic**: headlines and the wordmark, echoing the logo's forward-leaning italic.
- *Barlow* 400/500: body and UI.
- *Barlow Condensed* 600–700: numbers only (places, lanes, board times) with tabular numerals.
- Body 17px/1.6, line length ≤ 68ch. Sentence case except the EDGETIME wordmark.

## Positioning

Nigeria-first, but **not Nigeria-only**: copy speaks about athletics meets generally ("local currency, starting with naira", "country, state or region"). Avoid "made in/for Nigeria" framing on marketing pages.

## Layout concept

The page reads like walking from the stands onto the track: first you see the board, then how the meet runs, then who it serves, then the call to the start line.

```
┌──────────────────────────────────────────────────────────────┐
│ EdgeTime                           For organizers   [Request]│
├──────────────────────────────┬───────────────────────────────┤
│ Run the meet.                │ ┌ Results board (dark) ─────┐ │
│ We'll keep the time.         │ │ Men 100m · Final · sample │ │
│                              │ │ 1  L4  A. Okafor   10.21  │ │
│ Entries, fees in naira,      │ │ 2  L5  T. Bello    10.27  │ │
│ start lists and live results │ │ …  (times fill in, once)  │ │
│ in one place.                │ └───────────────────────────┘ │
│ [Request early access]       │                               │
├──────────────────────────────┴───────────────────────────────┤
│ photo band: athletes in the blocks (existing hero image)     │
├──────────────────────────────────────────────────────────────┤
│ From entry to final result — 4 lanes, numbered 1–4 because   │
│ it is a real sequence: open entries → collect fees → seed &  │
│ publish start lists → post results live                      │
├──────────────────────────────────────────────────────────────┤
│ Who it's for: organizers | athletes & clubs | fans (text)    │
├──────────────────────────────────────────────────────────────┤
│ Made for Nigeria: naira, slow mobile data, 36 states + FCT,  │
│ protecting young athletes' data                              │
├──────────────────────────────────────────────────────────────┤
│ Tartan band: "Hosting a meet next season?"  [Request access] │
└──────────────────────────────────────────────────────────────┘
```

Alignment: left-aligned throughout (start lists and results are read left to right).

## Principles

1. **One bold moment:** the results board. Times fill in once on page load, in finishing order, like a real board. Respect `prefers-reduced-motion` (show final state instantly). No other ambient motion.
2. Numbering only where it is a sequence (lane order = race order, steps 1–4).
3. No card grids with uniform shadows; sections are separated by lane lines (thin white rules on tartan, or infield-tinted rules on chalk) because lanes are the subject's own divider.
4. Real copy, written for an organizer. Sample data is labelled as sample and uses fictional athletes.
5. Quality floor: responsive to 360px, visible focus rings, WCAG AA contrast, reduced motion.

## Plan review (against the skill's generic-default list)

- Previous page used a near-black (`#0a0d12`) background with an all-caps "WHAT EDGETIME DOES" eyebrow and an all-caps tracked wordmark — both on the avoid list. **Changed** to a chalk page with a green-tinted results board, sentence-case labels, and a normal-case wordmark.
- A red-orange accent risks the "cream + terracotta" cluster. **Kept**, because tartan is literally the track surface, but paired with a cool chalk (not cream) and a condensed sans (not serif) so it reads as stadium, not editorial.
- Considered a "big number + stats" hero. **Rejected:** we have no real numbers yet, and the results board is more truthful to the product.

## Signed-in screens (account, organizations, admin)

Built 2026-12-14 with three guides together: `frontend-design`, DesignFIT Craft (workflow, rules, screenshot review at 375 / 1440 px) and the anti-slop designer. Use all three for every new screen.

**Brief.** Organizers, club and school admins, and EdgeTime staff, often on phones. Tool screens are scanned, not read: compact density, one primary action per view.

**Signature pattern: the start list.** Lists read like a heat sheet. Rows are separated by hairlines (lane lines); a narrow left column in Barlow Condensed with tabular figures holds the date or time, then the name in bold, then muted detail. Section titles are bold italic with a 2px sprint rule underneath and, where useful, a condensed count beside them. The current nav item or tab carries a 3px sprint bar, like an assigned lane.

**Navigation.** Desktop (1024px and up) uses a left sidebar: wordmark, Organizations (yours, then Register), Admin (Verify organizations with a condensed count of those waiting, Roles, Audit log), then Help, Language, your name (Profile and settings) and Sign out at the foot. Icons are Lucide at 20px, stroke 1.75, one per item. The current item gets the ice tint and a 3px sprint-deep bar on its left edge, the same marker as a selected option. Group titles are sentence case, muted, not uppercase. Phones and tablets keep the top header with the lane-line underline; admin section tabs show only below 1024px.

**Components added.** `AppSidebar`, `AppHeader` (signed-in header for phones and tablets), `PageHeading`, `Select` (native, styled like Input), `VerificationStatus` (icon + words, never colour alone), organization-type radio rows (selected row: ice tint + 3px sprint-deep bar), two-step remove (Remove, then "Yes, remove" / "Keep").

**Copy rules.** Plain sentences from the user's side: audit entries say "Verified Lagos Athletics Club", details show "Verified: empty, then 14 Dec 2026, 17:25:43" with names instead of ids. Buttons say what happens ("Register organization", "Grant role"). No em dashes in UI copy, no all-caps labels, no "A · B" strings, no arrows on buttons, no monospace.

**Avoided on purpose.** Card grids and shadows (lists use hairlines), gradients, eyebrow labels, number-plus-stat hero blocks. Amber stays reserved for timing digits.

**Dates and times** are shown in West Africa Time (`lib/format.ts`) until users can choose a time zone.

**Form behaviour.** React clears a form after each server action; forms remount from the returned values (`key={JSON.stringify(state)}`) so choices survive an error.


## Competition cards (2026-12-16, owner asked for card + image layout)

Competitions are now cards, not hairline rows: `components/competitions/competition-card.tsx`, used by the home page and athlete feed (`Fixtures`), the public `/results` index, the console competitions page and the organization page (via `CompetitionList`).
- **Redesign 2026-12-17** (owner: the card felt "mid"; better live state and type). The start date reads like a **lane number**: a big Barlow Condensed 800 numeral with month and year under it, set off by a 3px sprint lane line, beside the details (replaces the white date chip on the photo). Names are **Barlow Condensed 700 italic** at 24px, tight leading, two lines max (layout loads the condensed face in italic and 800). Places wrap to two lines with the flag; the action sits at the foot with a chevron. Cancelled: name struck through, card dimmed, "Cancelled" pill.
- **Media:** the banner at 2:1, or when there is none the sprint-deep track with white lane lines and the white mark. Top-right pill: "Cancelled", or in the console the status in words.
- **Live** (was "On now"; client asked 2026-12-16): its own layout. Night card, banner at 16:10 under a night gradient with the name over it at 28px and "Day 2 of 3" in amber above; a red "Live" pill like an on-air light (owner asked for red with a glow, 2026-12-17): `--live` #e0182b (white text 4.84:1), a breathing red glow `.live-glow` and a glowing white dot that pings (both still under reduced motion); amber stays for the timing details (day, beam, action); under the media a lane strip where an amber **timing beam** sweeps across (`.live-beam` in globals.css, the only ambient motion on a list of meets, parked mid-strip under reduced motion). No mark on live cards so it never sits behind the name. Everything else is white on the ice band (home) or chalk page.
- **Grid:** `CARD_GRID`, `auto-fill` at 18rem minimum, so it is one column on phones and as many as fit elsewhere. No breakpoints.
- This knowingly relaxes principle 3 (no card grids) for competitions only; no heavy shadows, border-only at rest, a faint lift on hover (off under reduced motion). Results boards and start lists stay hairline/board.
- Public competition page: banner (or lane lines) as a full-width night header with the name over it, organizer and the Register button in a strip beneath. The winner's row on a results board is tinted.
- Console: competition overview shows the banner and the programme counts as tiles; filters use the shared `Input` and `Select`.

## Athlete and auth screens (2026-12-16)

- **Athlete navigation** (`components/athlete/athlete-header.tsx`, client; five places since 2026-12-18 with My meets, and the same header on public pages for anyone with an athlete profile): from 768px every link (Feed, My meets, My athletes, Results, your name) is in the header with a 3px sprint bar under the current one; Register pages keep Feed marked. On phones the four places are a fixed tab bar at the thumb (icon + word, 64px tall, 3px sprint-deep bar on top of the current one, safe-area padding) and the header keeps only the wordmark and Sign out. `app/(athlete)/layout.tsx` pads the page by the bar's height.
- **Auth layout** (`app/(auth)/layout.tsx`): from 1024px a sprint-deep track panel (white lane lines, tagline, a static sample board with amber times, labelled Sample) sits beside the form, which is centred in the other column. Below 1024px it is the old single column with the wordmark on top. The panel is `aria-hidden`.
- **Register page:** shows the competition banner (3:1) above the title when there is one.

## Landing page, second pass (2026-12-16)

- **How it works** is a track: four numbered white discs joined by a lane line, horizontal from 1024px, vertical below. The numbers stay because it is a real sequence.
- **Who it's for** and **Built for real meet days** carry a Lucide icon each (stroke 1.75, in an ice chip); audiences are white cards on the ice band. **Where EdgeTime is today** marks each stage with an icon (check, clock, dashed circle) as well as its title, so status is never colour alone.
- The standalone photo band is gone. `hero-track.jpg` is now the background of the closing call to action, under a night gradient, so the photo has a job.
- Footer: wordmark, one line of what the product is, links with 44px tap height.

## Console working screens (2026-12-16)

Audited entries, start lists, results entry and timing on dev at 1440 and 375px: the screens were already sound (dense rows, rail on desktop and a menu on phones, no sideways scroll), so this pass fixed touch ergonomics instead of re-laying them out.
- **Competition tabs** on phones are one row that scrolls sideways and opens centred on the current tab (they used to wrap onto three lines). Client component.
- **Tap targets:** `Button size="sm"` is 44px tall below 768px and 36px from there up (Scratch, Remove, Keep, Require two people). Back links above page titles use the `.crumb` class and every `details > summary` has padding, both in `globals.css`, so they reach 44px without moving the layout.
- Timing download cards carry a download icon.
- **Left as is:** the 40px Save buttons beside the 40px mark inputs in entry, schedule and result rows (matched pairs; reaching 44 would make the dense rows taller), and inline links inside sentences.

- **Banner upload (edit page):** once a banner exists it is previewed in the two shapes it is cropped to (2:1 on cards, 4:1 across the competition page) and the hint asks for about 1600 × 800 px with the logo or name in the middle. The no-banner state is unchanged.

## Plain-language pass (2026-12-18)

Rule: every screen says what it is for in one sentence a first-timer (or a child) understands, and points to what comes next.
- **Console section header** (inside `CompetitionTabs`, all sizes): section title in bold italic, "Optional" in condensed muted beside add-on sections, one help sentence, and a "Next: …" text link with a chevron along the meet's order. Not on the overview or print views.
- **Overview steps** ("Get the meet ready"): numbered discs like lanes (check icon when done, plus sr-only "done / do this next / not done yet", so status is never colour alone); the next step gets the ice tint, the 3px sprint-deep bar and the only filled button. Count "N of 6 done" beside the title.
- **Results key**: a closed `details` under every public board; terms in Barlow Condensed, meanings in muted body text, two columns from `sm`.
- Copy keeps the house rules (no em dashes, no all-caps, buttons say what happens) and explains jargon in passing: bib number = "the number they pin on their vest", entry mark = "their best time or distance before this meet".

## Details page (2026-12-24)

The flow follows Roster's Details page, which the client's team already knows: one long page, a section list always in reach, actions under it, no Save button. The look is ours: white cards with a 3px sprint top edge, label left and answer right split by hairlines, the lane marker on the current section, and an Empty mark on sections with nothing in them. Help is a plain sentence under the setting, never behind an icon. Every setting says Saving, Saved, or what to fix, beside itself.

## Events page (2026-12-24)

Roster's flow again: gender first, then every event as a tick box, with a panel at the side to narrow the list. Age groups are not chosen here but on Schedule (client, 2026-12-25); a ticked event only lists the ones it has. Ours: women pink and men blue, counts beside every choice, ticked rows on ice, the same lane mark as Details for the current choice, and a locked box that says why ("4 entries"). Ticks save by themselves; the status sits beside the heading. On phones the panel becomes three gender buttons and one menu, and events run in two columns.

## Schedule page (2026-12-24)

- One row per round; cards below 54rem of list width. Every field saves by itself, and refusals say why and put the old value back.
- Nothing moves under a click: rows hold their order while focus is in the list, the bar for ticked rows is pinned to the bottom, and the save message is pinned to the top.
- Tick boxes look 20px but have a 44px touch area (`TICK`).
