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

## Tokens

| Name | Hex | Role |
|---|---|---|
| Tartan | `#B5432C` | Track surface. Primary brand colour, CTA band, lane accents. |
| Infield | `#1E5E3B` | Infield grass (and a quiet nod to the Nigerian flag). Links, success, secondary. |
| Board | `#16201B` | Results-board panel and body text. A green-tinted dark, not neutral near-black. |
| Amber | `#F4B41A` | Timing-board digits. Used **only** on the results board — the one bold thing. |
| Chalk | `#F3F5F2` | Page background. Cool, not cream. |
| Line | `#FFFFFF` | Lane lines, surfaces. |

**Type:** one superfamily, Barlow (grotesk with roots in road and stadium signage).
- *Barlow Condensed* 600–700: display headlines, lane numbers, board times (tabular numerals).
- *Barlow* 400/500: body and UI.
- Scale (1.25 major third): 14 / 16 / 20 / 25 / 31 / 39 / 49 / 61 / 76. Body 17px/1.6, line length ≤ 68ch.
- Sentence case everywhere. No all-caps eyebrows, no single-word headline accents.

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
