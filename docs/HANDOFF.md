# EdgeTime handoff (last updated 2026-12-30, end of session)

# START HERE (new session)

Read this section first. It is the current state and the plan; everything below "History" is older notes kept for
reference (where they disagree with this section, this section wins). Do not change the plan or its order without
the owner saying so.

**In one minute:** everything up to TODO.md 173, and 175 and 176, is live on edgetime.ng. **Next: the timing system, in a new session (see "Timing system" just below).** **Planned after the basics
(owner, 28 Dec 2026):** language, date and time format, two-factor sign-in, linked Google/Apple/Facebook accounts and
What's new. Their places are already in the settings (`app/(app)/account/settings.tsx`), marked "Coming later". Prod's last migration is `20270326000000`.
Dev's migration list is 7 longer, because small follow-up fixes there were merged into one file before prod. The next free
numbers are TODO 193, a migration after `20270326000000`, and DB test `096` (TODO 174, migration `20270317000000` and test `088` are the timing system, on dev only). Audit findings not fixed yet are listed under section 1.
How to work, test and go live is in the `edgetime` skill (on the owner's computer) and in sections 5 and 6.

**Live since 30 Dec:** 175, client videos WA0009 to WA0012 plus eight event types (migration `20270318000000`), and 176, the officials' new names and rights with "Races are timed" by hand or electronically in Details (migration `20270319000000`). They went live without the timing
system (174), which is only on the owner's computer (`main` there) and on dev. **Prod does not have migration `20270317000000`.**
Ask the client for: a check of the events of each new sport (183), the rest of the start list video, the attachment that did not arrive.
**Also live since 2 Jan 2027:** 196, "Built by RyderTech" link in the site footer and `js-yaml` 4.4.1 (no migration).

**Also live since 1 Jan 2027:** 189, indoor and outdoor meets offer only the track and field events that fit (no migration). Ask the client to check the indoor list.

**Also live since 1 Jan 2027:** 191 and 192, swimming (migration `20270326000000`; test meet "Zz Swim Meet"). Ask the client: event list, pool length, split times.

**Asked by the client on 1 Jan 2027:** open the other sports one by one (their events are in the catalogue, hidden by `soon` in `PROFILES`), each with its own list on Events. Next: cycling, rowing, canoeing; CrossFit, greyhound and horse racing.

**Also live since 1 Jan 2027:** 188, the men's short track heptathlon adds up its points, and Overall points shows the total, place and gap after each event (migration `20270325000000`; "Zz Points Meet" on dev has one started). Ask the client: outdoor men's pentathlon, women's decathlon.

**Also live since 1 Jan 2027:** 186, two athletes in a lane in the 800m (migration `20270323000000`), and 187, indoor or outdoor (migration `20270324000000`; the client still sends the indoor rules).
**Also live since 1 Jan 2027:** 184, those seven sports say "Coming soon" until the owner opens them (no migration).
**Also live since 1 Jan 2027:** 183, events for the seven other sports (migration `20270322000000`).
**Also live since 1 Jan 2027:** 178, meet managers see the officials (migration `20270321000000`), and 179, seeding by World Athletics (no migration).
**Live since 1 Jan 2027:** 177, the Viewer role is gone (the client's answer); migration `20270320000000`, viewers became meet managers.

## Timing system: the next session starts here (owner, 30 Dec 2026)

**What the client's side told the owner (tips, not a finished design):**
- The timing system and the website exchange files ("a file transfer protocol"), between the camera and EdgeTime.
- On the timing computer there is one folder, maybe called `edgetime`, with two folders inside, `in` and `out`.
- `in`: the start lists. The camera system picks them up from there.
- `out`: when a race has been timed, the camera system puts the result there, and EdgeTime uses it to show the result.

**Order of work:**
1. Study Roster's timing first, in depth: the owner signs in at admin.rosterathletics.com in the browser pane. Only look: change,
   save, send or invite nothing, and take no personal data. Ask the owner before downloading anything, such as Roster's
   "Agent config" (it may hold keys). Look at the timing settings of a meet, the file formats and names, how files get to and
   from the laptop, what happens to a corrected or repeated result, unmatched athletes, wind, DNS/DNF/DQ, relays, and field events.
   Our notes from 17 Dec are in section 4b ("How Roster does timing") and `docs/REFERENCE-ORGANIZER-CONSOLE.md`.
2. Write the design in plain words and get the owner's yes before building. Then build our own version of it, on dev first.

**What EdgeTime already has (build on it, do not start over):** the Timing page (`app/(app)/competitions/[id]/timing`), marked "Being
built", with files by hand: FinishLynx (`.evt`, `.ppl`, `.sch` out, `.lif` in; `lib/timing.ts`) and TimeTronics Argus (`.par`
out, `.txt` in; `lib/argus.ts`); `lib/timing-races.ts`, `timing-actions.ts`, `timing-import.tsx`; tests `timing.test.ts` and
`argus.test.ts`; migration `20261220000000_timing_numbers`. `event_rounds.timing` (hand, fat or null) is chosen on Schedule and nothing reads it yet.
`docs/ARCHITECTURE.md` sections 2 and 3 describe a Bridge on the venue laptop; camera results are only ever provisional until officials approve.

**To settle in the design:**
- A website cannot read or write a folder on a laptop by itself. Something must carry the files: a small EdgeTime program on
  the timing laptop that watches the two folders (what our Bridge and Roster's agent are), or a real FTP server. Find out
  whether they mean FTP itself or just the shared folder, and whether FTP can run on our hosting at all.
- Names: `in` and `out` are seen from the camera's side here. Confirm it, so the two are never swapped.
- Bad internet at the venue, half-written files, the same file twice, a corrected result after approval, who may connect a laptop to a meet.
- Ask Mr Bola (the owner's contact for timing): which cameras and software and which version, and real sample files of a
  start list and a result (they hold personal data: use the structure only).

**How to work in that session (owner's choice):** Opus on high effort for accuracy; Sonnet on medium as subagents for lighter tasks, if
needed. Payments, translation and the daily registration email stay on hold.

**Live since 30 Dec:** 173, the client's menu order, Records inside Statistics, a Language menu in the public header
(English only; the owner told the client that translation is a later feature). No migration.

**Live since 30 Dec:** 172, the Statistics tab (was Scoring), "Educational institution" as a level, no "Medals count for" on Details
(no migration). The client will send: more event types with their events, and what the data analysis should show. Build neither before that.

**Live since 29 Dec:** 171, no downloads for organizers (no migration).

**Live since 29 Dec:** 170, at most three devices per account (migration `20270316000000`).

**Live since 29 Dec:** 168, log-off after one hour away (no migration); 169, 40 yards under Test events (migration `20270315000000`).

**Live since 28 Dec:** 165, registering athletes and clubs from Entries.

**Live since 28 Dec:** 167, bibs are read-only on Start lists. No migration.

**Live since 28 Dec:** 166, only EdgeTime creates organizations.

**Client voice note, 28 Dec 2026 (166 covers the first two points; still open: may a paying organizer have an organization
name behind their meets, set up by EdgeTime? That is how it works now):**
- An organizer is someone who paid to use EdgeTime. They create events and register athletes and missing clubs. They must
  not create organizations; only EdgeTime does. An organization itself does not host events.
- Nobody should just sign up and start hosting: they contact EdgeTime first.
- Payment is still being thought out by the client: maybe a percentage per event, with a wallet to withdraw the rest from.
  Do not build it until the client has decided.

**Live since 28 Dec:** 164, the required club and the "Create a new club" form on the entries page (client video). Ask the client
whether athletes, coaches and the organizer's "Add athlete" form should require a club too.

**Where we stopped (break, 2026-12-29):** nothing is half-built, 171 is the last change. The owner has two texts to send
the client: what 168 to 171 changed, and the open questions (may the timing system start; how payment works; is the email
address for hosting requests right; may a paying organizer have an organization name; must "Add athlete" and athletes who
register themselves also choose a club; are results public before final approval; what happens to results and medals when
someone withdraws after an official final; which languages). Start nothing new until the client answers:
- Timing system: the owner starts it in the next session (30 Dec, see above). Agree the design first; ask Mr Bola which
  equipment and software will be used, and for sample files.
- Daily email about new registrations: on hold by the owner. Ask before starting it.
- Compared with Roster (from our notes of 25 Dec, not a new look): the big gaps are automatic timing and payments (on
  hold). Small ones: hide only an event's time, hide a meet from search, out-of-competition athletes, more bib sorting,
  name and birthday display, notify followers of news, own registration questions.
- To check on live when the owner is signed in as an EdgeTime admin: "Bib list (CSV)" still shows on Participants and bibs,
  and an ordinary organizer does not see it (171).

**Done on 2026-12-26 (138 to 142), all from client feedback on officials:**
- 138: officials for chosen events, the call room's Save and DNS, and two approvals of a result.
- 139: every official sees only their own pages (call room: Check-in; event and head officials: Check-in and Results).
- 140: Event official has a Category dropdown (All events, Track, Jump, Throw), then every event of it or picked ones.
- 141: call room and event officials can change or clear a tick or X, within the check-in times.
- 142: PDFs write the country in a Country column where the flag was. Screens keep the flag.

## 1. State right now
- **Long lists, 2026-12-28 (TODO.md 149), live:** any query that can pass 1,000 rows goes through `allRows`, with an order that never changes; bibs through `loadBibs`. The slow access rules it met are fixed in TODO.md 150.
- **Attempts and timing files, 2026-12-26 (TODO.md 148), live:** a box of a field event is saved by sending only that box; `mergeAttempts` in `lib/field.ts` and `p_expected` of `save_field_attempts` keep what others saved. `MAX_ATTEMPTS` needs three limits to agree: `lib/field.ts`, the check on `field_attempts`, and the tie-break check on `result_revisions` (one less). Never raise error code 40001 in a function the app calls: the API may retry it.
- **Audit of 2026-12-26, not fixed yet:** withdrawing after an official final changes medals but not results (the client must choose the rule).
- **Tap list on the public results, 2026-12-26 (TODO.md 147), live:** `RoundList` (`components/competitions/round-list.tsx`, was `round-picker.tsx`). Without `?round=` phones show only the list, with it only the result; wide screens show both. Links end in `#result` so a tap far down the list lands on the result. `LinkPending` is the spinner. No migration. Speed on live, measured 2026-12-26 on the demo meet from the owner's connection: the server answers in about 0.03 s, a tap on a round takes 0.5 to 0.9 s. Time pages over one open connection (`x-hcdn-upstream-rt` is the server's own time); a new `curl` per page mostly measures connecting. On dev, if new styles do not show, the pane's offline worker may be stuck on an old stylesheet: unregister it on localhost and reload.
- **Round summaries, 2026-12-26 (TODO.md 146), live:** `RoundSummary` in `heat-board.tsx`, from `roundSummary`; `lib/round-board.ts` builds the heats for the public page and the console summary. Public addresses: `?round=<round id>:summary` or `:<heat number>`; a plain round id still works. Heat times and states come from `public_heats`. Migration `20270301000000` on dev and prod (identical).
- **Two standings switches, 2026-12-26 (TODO.md 145), live:** `competitions.medal_table` and `athlete_points` are the on/off switches; `scoring_points` is now only the points per place (not "empty = off" any more, as TODO.md 104 below says). Migration `20270228000000` on dev and prod (identical). The event summary of 145 was replaced by 146.
- **Bib numbers, 2026-12-26 (TODO.md 144), live:** `BibEditor` in `entry-forms.tsx` saves through `saveBib` and `useBoxes`; `BibAllocationForm` asks for the first number in a pop-up. No migration.
- **Call room officials for chosen events, 2026-12-26 (TODO.md 143), live:** `takesEvents` in `lib/competition-roles.ts` and `set_role_events` now include `check_in_official`. Migration `20270227000000` on dev and prod (identical).
- **Officials correct check-in marks, 2026-12-26 (TODO.md 141), live:** `mark_check_in` no longer refuses with `locked`. Migration `20270226000000` on dev and prod. A DNS already written into the results stays when the mark changes; it is corrected on Results.
- **Event officials by category, 2026-12-26 (TODO.md 140), live:** `event_groups` beside `event_ids`; `OfficialEvents` is the dropdown, `eventKind` in `lib/competition-roles.ts` must match `private.has_event_role`. Migrations `20270224000000` and `20270225000000` on dev and prod. TODO 139 (officials see only their own pages) is live.
- **Officials and two approvals, 2026-12-26 (TODO.md 138), live:** who may do what per event is `forEvent` in `lib/competition-roles.ts`; official-only people get `desk` pages (`desk-header.tsx`). The button an official sees on Results is `step` in `heat-table.tsx`, and must match `private.guard_heat_approval`. DNS for the absent is written with the first result, not on Save, because any result locks the start list. Migrations `20270222000000` and `20270223000000` on dev and prod (identical).
- **Men's pentathlon, 2026-12-26 (TODO.md 135), live:** the official order, ending with 1000m. Migration `20270220000000` on dev and prod (identical).
- **What limits entries, 2026-12-26 (TODO.md 134), live:** `competitions.limit_by` (`entries`, `standard`, `both`; saved meets are `both`), read by `private.event_full` and `private.meets_standard`, and by `usedStandard` in the app. Migration `20270219000000` on dev and prod (identical).
- **Club and country in the athlete search, 2026-12-26 (TODO.md 133), live:** `search_athletes` has two optional arguments, `p_club` and `p_country`. Migration `20270218000000` on dev and prod (identical).
- **Pentathlon events and the requests switch, 2026-12-26 (TODO.md 132), live:** `Pen` and `Pensh` are in `private.combined_parts` like the decathlon. `competitions.registration_open` and `competition_events.entries_open` move each other by triggers; Details shows it at once through `requests` in `DetailsProvider`. Migrations `20270217000000` and `20270217000100` on dev and prod (identical).
- **Marathon label, 2026-12-25 (TODO.md 131), live:** `competition_events.race_label` (only for `Mar`), chosen on Events through `saveRaceLabel`, names in `RACE_LABELS` in `lib/hurdles.ts`, shown by `EventFacts`. Migration `20270216000000` is on dev and prod (identical).
- **Results inside combined events, 2026-12-25 (TODO.md 130), live:** each event of a decathlon or heptathlon is an `event_rounds` row of kind `part` (`part` 1 to 10, `part_code`), made by the database when the event is added (`private.combined_parts` holds the events and scoring constants). Its final is "Overall points" (`Round.overall` in `lib/rounds.ts`): no heats, always read through `combined_results(event)`. In `lib/rounds.ts` a part's `def` is its own event; use `round.name` for a round's name and `round.eventName` for the event it belongs to. Migrations `20270215000000`, `20270215000100` and `20270215000200` are on dev and prod (identical). To add the pentathlon, add its rows to `combined_parts`.
- **Kinds of organization, 2026-12-25 (TODO.md 128), live:** `ORG_KINDS` in `lib/orgs.ts` is what the form offers; `ORG_KIND_LABEL` also names the three older kinds. Migration `20270214000000` is on dev and prod (identical).
- **Checked-in athletes as PDF, 2026-12-25 (TODO.md 127), live:** `/competitions/[id]/check-in/print` (`?event=` for one event). It shares `lib/check-in-rows.ts` with the Check-in page; `loadCompetition` lets check-in-only people open these two pages. No migration.
- **Registration in Details, requests in Entries, check-in desk, 2026-12-25 (TODO.md 126), live:** `/registration` and `/requests` redirect (`next.config.ts`) to `/details#registration` and `/entries?view=requests`; their rows come from `lib/registration-rows.ts` and `lib/request-rows.ts`. `entries.absent_at` beside `checked_in_at` (never both); marks go through `mark_check_in(entry, 'in' | 'absent' | null)`, final for officials (`locked`). `checkInOnly` in `lib/competition-roles.ts` decides who gets only the check-in page: `loadCompetition` redirects them there and the layout shows `GuestShell` with `desk`. Migration `20270213000000` is on dev and prod (same fingerprint). `set_check_in` stays as a wrapper for pages still open from before and can go later.
- **Check-in extras, 2026-12-25 (TODO.md 125), live:** `competition_events.check_in_opens` and `check_in_closes` (minutes before the earliest round start); `set_check_in` refuses with `not_open_yet` or `closed`, and `checkInState` in `lib/check-in.ts` must say the same. `check-in-board.tsx` keeps taps itself until the page has caught up; `check-in-times.tsx` holds the settings. Migration `20270212000000` is on dev and prod (same fingerprint).
- **Requests table, 2026-12-25 (TODO.md 124), live:** `/competitions/[id]/requests` (`requests-table.tsx`, `request-actions.ts`); search, filters, sorting and the CSV run in the browser on rows the page sends (`lib/requests.ts`). The page loads 1,000 requests at a time until it has them all. Accepting uses `accept_registrations`, declining `decide_registration` ten at a time. No migration.
- **Registration settings, 2026-12-25 (TODO.md 123), live:** `/competitions/[id]/registration` (`registration-board.tsx`, `registration-actions.ts`); the meet's switches save through `saveDetails` (`SWITCHES` in `details-actions.ts`). What athletes are asked is `marksAsked` in `lib/registration-marks.ts`. Closed and full are refused in `private.guard_registration_visible`; every way of accepting goes through `private.accept_registration`. Migrations `20270211000000` and `20270211000100` are on dev and prod (same fingerprint).
- **Check-in official, 2026-12-25 (TODO.md 121), live:** role `check_in_official`, `canCheckIn` in `lib/competition-roles.ts`, `set_check_in` in the database. Both `20270209…` migrations are on dev and prod (same fingerprint).
- **Throwing weights, 2026-12-25 (TODO.md 120), live:** the tables are in `lib/hurdles.ts` (`standardSize`, `sizeText`); `EventFacts` takes one `size` = `hurdle_cm ?? implement_g`. A meet's own value is saved by `saveEventSize` in `schedule-actions.ts`. Migration `20270208000000_throw_weights` is on dev and prod (same fingerprint).
- **Bar heights, 2026-12-25 (TODO.md 118), live:** `moveBar` in `result-actions.ts` calls `public.move_bar`.
- **Attempts, 2026-12-25 (TODO.md 117), live:** one box is `components/competitions/attempt-box.tsx`; what its list offers is `ATTEMPT_CHOICES` and `BAR_CHOICES` in `lib/field.ts`, and the most attempts is `MAX_ATTEMPTS` there and a check on `field_attempts` (change both).
- **Start lists page, 2026-12-25 (TODO.md 116), live:** `components/competitions/start-table.tsx`, saving through `start-list-actions.ts`. The boxes that save themselves are `useBoxes` in `use-boxes.tsx`, shared with Results (`heat-table.tsx`); the list of races comes from `lib/race-events.ts` for both. `entries.initial_pb`, `initial_sb` (event's unit) and `start_note` are typed there; read bests only through `round_bests`, which takes the better of typed and known. Migration `20270205000000_start_list_boxes` is on dev and prod (same fingerprint).
- **Results page, 2026-12-25 (TODO.md 115), live:** `components/competitions/race-list.tsx` and `heat-table.tsx`, saving through `result-actions.ts` (each save refreshes the page once, after the last one in the queue). A result with a null status is a cleared one. `result_extras` holds who goes through by hand and reaction times; anything that builds rows for `buildBoard` or `qualify` must pass `advance` on. Scoreboard: `app/scoreboard/[id]`. Migrations `20270203000000` and `20270204000000` are on dev and prod (same fingerprint). New meets start with the two-person rule on, so one organizer alone is refused on Finished until they switch it off in the race's menu.
- **Client corrections part 1, 2026-12-24 (TODO.md 91):** names pink (women) or blue (men) everywhere via `nameColor`; new name spots must use it, with `Avatar` and `Flag`. Events must have an age group. More client corrections are coming.
- **Finals, Timing, sidebar scrollbar, 2026-12-25 (TODO.md 114), live:** `final_b` is labelled "Finals". `event_rounds.timing` is 'hand', 'fat' or null, chosen on Schedule; nothing reads times from it yet, so the timing system should start there.
- **Age groups only on Schedule, 2026-12-25 (TODO.md 113), live:** an event ticked on Events has `age_group_id` null until Schedule gives it one (`add_event_age_groups` for several events, `set_event_age_groups` for one). Prod has every migration up to `20270202000000`.
- **Hurdle heights, combined events, required picture, 2026-12-25 (TODO.md 112), live:** `lib/hurdles.ts` holds the height table and the events of a decathlon and heptathlon; `EventFacts` shows both, so use it wherever an event is named. `competition_events.hurdle_cm` is a meet's own height (null = standard). `private.require_photo` refuses a new athlete profile without a picture. Migration `20270131000000_hurdles_and_pictures` is on dev and prod.
- **Schedule page, 2026-12-24 (TODO.md 111):** `components/competitions/schedule-board.tsx`, saving through `schedule-actions.ts`; age groups go through `set_event_age_groups`. Rows keep their order while focus is in the list, and the bar for ticked rows is pinned to the bottom, so nothing moves under a click. Migration `20270130000000_schedule_board` is on dev and prod (same fingerprint).
- **Events page, 2026-12-24 (TODO.md 110):** `components/competitions/events-board.tsx`, saving through `saveEvents`. Groups come from `PROGRAMME` and `eventGroup` in `lib/events.ts`; which gender an event is for is `event_definitions.only_sex` (`eventAllowed` mirrors the database guard). To add an event, insert it in a new migration. A mixed event is no longer always a relay: use the athlete's own sex for name colours. Migrations `20270129000000`, `20270129000100` and `20270129000200` are on dev and prod (same fingerprint).
- **Registration switch, address, search names, 2026-12-24 (TODO.md 109):** on Details. Whether people can register is always `registrationWindow` in `lib/competitions.ts`; the database refuses the same in `private.guard_registration_visible`. Migration `20270128000000_registration_switch_address_search_names` is on dev and prod (same fingerprint).
- **Details page, 2026-12-24 (TODO.md 108):** `/competitions/[id]/details` replaces the edit form (`/edit` redirects), modelled on Roster's Details because the client's team knows it. Settings save themselves through `saveDetails`; to add one, add it to `CompetitionInput`, `COMPETITION_COLUMNS` and `competitionInput`, then a `SettingRow` on the page. No migration.
- **Accept all requests, 2026-12-24 (TODO.md 107):** button on Entries, `accept_registrations(ids)` runs `decide_registration` for each. Migration `20270127000000_accept_registrations` is on dev and prod (same fingerprint).
- **Whole-team entry, 2026-12-24 (TODO.md 106):** `/register/[id]/squad` sends many athletes' requests through `register_squad`, which calls `register_for_events` per athlete, all or nothing. Migration `20270126000000_register_squad` is on dev and prod (same fingerprint).
- **Athlete points and one-sex events, 2026-12-24 (TODO.md 104):** standings show the team medal table and, apart from it, points per athlete (`pointsTable` in `lib/scoring.ts`). `scoring_points` holds real points again and is still the on/off switch (empty = off). Migration `20270125000000_one_sex_events` is on dev and prod (same fingerprint). A women's decathlon added before the rule can be hidden or removed, but a meet holding one can't be copied with "Start from a past competition".
- **Athletes are view-only for organizers, 2026-12-24 (TODO.md 103):** only platform admins change or delete a row in `athletes`, or remove a club that has athletes. Migration `20270124000000_athletes_view_only` is on dev and prod (same fingerprint). "Organizer login" is now "Admin login". New athletes need a birth date (TODO.md 105); older ones saved without one can only get it from support.
- **Beginner guide, 2026-12-24 (TODO.md 100):** lessons shown by `CompetitionTabs` on each meet page; they quote the page's button names, so rename both. Cookie `et_guide`. Always reachable from Help in the menu (`/help`, a console-only path) and "Help with this page". "Show me where" finds page sections by the selectors in `LESSONS.where` (mostly `aria-labelledby` ids), so keep those too. Demos are in `guide-scenes.tsx`, keyframes `guide-*` in `app/globals.css`.
- **Create an athlete from the Entries search, 2026-12-24 (TODO.md 99):** `create_entrant` (birth date required) and the "Added by" tag from `athlete_adders`, staff pages only. Migration `20270123000000_create_entrant` is on dev and prod (same fingerprint).
- **Club members, 2026-12-24 (TODO.md 97):** a verified club, school or university accepts the athletes who chose it, on `/organizations/[id]/members`. The link between a club name and its account is made only when EdgeTime verifies the organization; to link one whose name or type changed later, remove its verification and verify it again. Migration `20270122000000_club_members` is on dev and prod (same fingerprint). Next idea: enter all confirmed members in a meet at once.
- **Middle names, 2026-12-24 (TODO.md 96):** names read "Ada Grace OKAFOR", even when the middle name was saved with the last name. `listName` and `private.list_name` must stay equal. Migration `20270121000000_middle_names` is on dev and prod (same fingerprint).
- **Search every athlete, and names as "Ada OKAFOR", 2026-12-24 (TODO.md 95):** `search_athletes` in the Entries picker (verified organizations only); every name goes through `listName`. Migrations `20270120000000` and `20270120000100` are on dev and prod (same fingerprint).
- **Shared club list, 2026-12-24 (TODO.md 94):** `ClubPicker` over `club_directory`; clubs are matched by name without case, spaces or punctuation (`clubKey` in `lib/clubs.ts` must stay equal to `private.club_key`). Migration `20270119000000_club_directory` is on dev and prod (same fingerprint).
- **Adding athletes to an event, 2026-12-24 (TODO.md 93):** a searchable dropdown that lists people who registered first. Migration `20270118000000_enter_registered` is on dev and prod (same fingerprint). Clubs: see TODO.md 94.
- **Front page lists, 2026-12-24 (TODO.md 92):** Upcoming (two columns, countdowns) and Highlights (finished meets); a meet moves over by itself when it ends.
- **Landing page simplified 2026-12-24 (TODO.md 87, 88):** `/` is a search box, filters and the two lists above; filtering opens `/results`; organizer information is on
  `/for-organizers`. Older notes about home page sections, fixture cards and `SiteHeader` no longer apply.
- **Live since 2026-12-24 (TODO.md 85 and 86):** locked athlete details, profile pictures, the support screen
  `/admin/athletes` (migration `20270117000000_locked_profiles_photos`, dev and prod), and the Google sign-in button, which
  stays hidden until the owner switches Google on in Supabase (dev first).
- Everything is committed, pushed and live on https://edgetime.ng and https://admin.edgetime.ng (last code commit
  `dfede0b`, then its go-live docs commit). Nothing uncommitted (check with `git status`).
- Prod and dev have every migration in `supabase/migrations/`, the last four being `20270112000000_copy_age_rule`,
  `20270113000000_sponsor_details`, `20270114000000_team_on_registration` and `20270115000000_relay_meet_team` (each
  fingerprinted dev vs prod; see docs/DATABASE.md). Dev keeps an old, unused service_role execute grant on some
  functions that prod lacks.
- `npm run check` passes: 30 test files, 167 tests. DB tests `supabase/tests/001`–`034` pass on dev.
- Done 2026-12-21 (TODO.md entries 65–71): sign-out goes to the public home page; desktop console sidebar collapses
  to an icon strip (cookie `et_sidebar_collapsed`) and pops out on hover; sidebar scrollbar hidden; copy-setup copies
  the age rule; public Sponsor tab with write-up, contacts and social links; athletes and coaches
  pick a meet team on the Register page (teams option B).
- Owner rule since 2026-12-21: browser-test every change on dev (DB-only ones too) before asking to push.
- Prod Surulere Open (`2a18fc48-…`) keeps its test news post, test logo and organizer note (owner said keep); its
  Sponsor tab shows "Our sponsor" until a sponsor name is typed.
- Next.js 16.5.3. **Before every push run both `npm audit` and Hostinger's `hosting_nodejs_list-vulnerabilities`
  for edgetime.ng** (owner's rule).
- Live demo meet `010b29fa-…` now has a demo meet record (men's 100m MR 10.45, "Demo Record Holder", 2024) so the MR
  flag shows on the winner's 10.39. The owner said keep it.
- The local dev server (`edgetime-dev`) may still be running; the browser pane is signed in to dev as the organizer.

## 1a. Done 2026-12-18
- Field events attempt by attempt: series boxes (mark + wind in one box, X foul, – pass; best becomes the result) for
  jumps and throws; bar heights + o/xo/xxo/xxx grid for high jump and pole vault, "out" after three failures in a row.
  Official tie-breaks (next-best marks; HJ/PV countback) stored as `result_revisions.tiebreak` and used everywhere
  places are worked out (console, public board, qualification, scoring, print). Series on the public board and print
  (lowercase o/x: a capital O reads as 0 in Barlow). Not done: HJ jump-offs, attempt order after round 3, editing
  attempts in an already official heat is untested.
- Records: Records tab per meet (WR/AR/NR/CR/MR per event, holder, year); results flagged MR/=MR on console, public
  board (amber) and print; only the round's best legal performance is flagged (a multi-heat round counts as one race:
  shortcut noted in lib/records.ts). Not done: edit in place, copy with template, update the record from a result.
- Check-in: per-meet switch (off by default) and a phone-first Check-in tab (managers, referees, results officials);
  with it on, first rounds are seeded from checked-in entries only. "Scratch the N not checked in" per event added 2026-12-20 (TODO.md entry 61).

## 1a2. Done 2026-12-18 (after the break): UX clarity pass
- Console section headers with plain help and Next links, "Get the meet ready" steps on the overview, entry-mark
  explainer, public "What do the letters mean?" key, homepage roadmap brought up to date (owner: timing is not finished, so
  the homepage must not present it as built), fans line in the hero,
  filters on the console competitions list only from five meets. TODO.md entry 57, docs/DESIGN.md "Plain-language pass".
- Not changed (claims to confirm with the owner): homepage FAQ "What happens if the internet drops at the venue?" says
  results are held and sent once the connection returns; check that offline capture really exists before a client sees it.

- My meets tab for athletes/coaches (registrations + history from the public boards) and the athlete tabs kept on
  public pages; TODO.md entry 58. Entries an organizer made directly now show too, if the athlete record is linked to the account or to a coach's athlete (entry 59, `my_entries()`). Records the organizer typed in by hand with no link still do not.

## 1b. Done 2026-12-17 (second half, after the break plan)
- Roster comparison done (gap list in §4 item 1). Corrections found while building: contact email/phone, start/finish
  times, bib allocation (start number, club/name order) and "Clear all bib numbers" already existed.
- Competition extras: live stream link ("Watch live" on the public About page), sponsor name + website, "Hide scratched
  entries" on the public participants list (form section "On the public page").
- Bib ranges: "Who" choice in the Bib numbers box (number one age group at a time with its own start number).
- Use as template: "Start from a past competition" box on an empty meet's Events page copies age groups, events,
  rounds, schedule (same weekday/time) and scoring points. Not yet seen on prod; on dev the "Copied…" notice did not
  show after the redirect (copy worked) — check it on first real use.
- Not built from the quick wins (and why): registration on/off (the close date covers it), check-in toggle (no check-in
  feature yet), birthday visibility (never public), sponsor logo/cover images (needs upload, medium).
- Still open from the gap list: initial records, PB/SB on entries, teams, age-group rules, extra affiliations, relay
  teams overview, competition feed, custom scoring tables, sponsor images; then the timing build.

## 2. Done in the last sessions (2026-12-16/17, TODO.md entries 49–56)
- 49 Per-competition access: Access tab, invite by link to one meet as Manager / Referee / Results official / Viewer;
  role-aware console (`competitionAccess` in `lib/competition-roles.ts`). Owner tested a Viewer invite live.
- 50 Print/PDF (browser "Save as PDF") for start lists, results and the bib list; bib list CSV; CSV athlete import for
  organizers (registry) and coaches (My athletes), template `public/templates/athletes.csv`. PDF import was declined
  on purpose (PDFs hold no reliable columns); coaches paste a PDF table into Excel and save as CSV.
- 51 Import UX redesign: drop zone under the page heading, instant check and preview before adding (owner: people
  won't scroll past a long form; always use the ui-ux-pro-max skill for UI).
- 52 Scoring: points preset per meet; team standings (overall, women, men, per age group) and top scorers; console
  Scoring tab, public Standings tab.
- 53 Event visibility: Hide/Show per event; hidden events vanish from every public view, staff still see them.
- 54 Signed-in visitors see Dashboard instead of Sign in (organizers to the console, athletes to /feed;
  `GET /auth/me` for the cached homepage).
- 55/56 Competition card redesign: date as a lane number, condensed italic names, live cards with the name over the
  banner, a sweeping amber timing beam and a red glowing "Live" pill (`--live` #e0182b). Rules in docs/DESIGN.md.
- Commits from another session also went live on 2026-12-17: homepage Recent results, create-competition fields
  (registration close, About, contacts, banner), "Live" label on cards.

## 3. Live data to know about (do not delete without the owner's yes)
- **Demo meet for the client** (prod): "EdgeTime Demo Meet 2026", id `010b29fa-dab4-4f58-bf20-ef0c4af5b985`,
  https://edgetime.ng/results/010b29fa-dab4-4f58-bf20-ef0c4af5b985. Fictional athletes only; About tab says so;
  one-person approval for this meet only. **Owner decision: keep it until development is finished.**
- **Abuja Open Championships 2027** (prod, `8915aba6-7146-493d-b5c3-5f70d7c35a3f`): the owner's test meet. Its 100m Men
  U23 times were fixed at the owner's request; qualifiers (quarterfinals Q3, semifinals Q1) left for the owner to check.
- Real people on prod: the owner's athletes KENNETH Victor and MICHAEL James (club Ryders) must never be used as demo
  data. Roster/Argus sample files from the client contain real personal data: use them only for structure.
- **Dev demo data** in competition `616be094-533c-43fc-88b7-daa192e1f66a` (Benin Open 2027, used for the client video):
  cleanup still waits for the owner's decision. Its 100m final (`8c2bb9e3-…`) must keep `starts_at` null (it was set
  temporarily for checks and reset each time).

## 4. Next (as of 2026-12-29, end of session)
New client feedback comes first. Otherwise in this order, asking the owner before starting each one:
1. Email the registered athletes: live, TODO.md 160. The Resend plan's 100 emails a day limit it to 70; the owner decides on an upgrade.
2. Rest of the registration settings: who gets an email when someone registers. On hold by the owner, 28 Dec (the information PDF is live, TODO.md 163).
3. Timing system: next, in its own session (top of this file). It is not finished, so never present it as
   built. Payments stay on hold.

**Waiting on the client:**
- Should the track official also handle the jumps and throws inside a decathlon, heptathlon or pentathlon? Today they do:
  combined events count as track.
- Should the public see results before the final approval? Should managers need two approvals too? (Today a manager can finish alone.)
- Do half marathons and 10km races need the label choice (gold, silver, bronze)? Should call room officials see athletes' photos?
- Throwing weights for U12 to U16; the U16 men's hurdle height (84.0 cm); what R means in their results (retired?); one or
  two decimals for hand times; whether "Final" and "Finals" both stay; the wording under each kind of organization.
- Feedback on stage one, Results and the high jump page.

**Waiting on the owner:**
- Google sign-in keys (dev first), and Supabase's leaked-password protection.
- A test on a real phone: install, offline, picture upload.
- Old women's decathlon and two older women's 110m hurdles still in live meets.
- The live official in "ABUJA 2027" is for every event; "Change events" on Access limits them.

**Not checked yet:** signed-in pages on live (they need the owner's sign-in); a real invitation email, and the invitation page
opened from one; a PDF actually saved or printed, and a long country name in it; two officials marking at once.
DB test 069 was not rerun after 140 (071 covers the functions that changed).

**Known limit:** a DNS already written into results stays when check-in changes the athlete to here; correct it on Results.

**Offered, not started:** "Event type" wording for "What kind of competition/organization is it?"; hide only an event's time;
hide a meet from search; one race for several age groups; out-of-competition athletes; more bib sorting; name display and
birthday settings; notify followers of news; give a whole organization access; own questions on the registration form;
support tools to rename or merge clubs; Apple sign-in; offline result entry; push alerts.

**Test data on dev, to remove once the owner has finished looking** (result rows are append-only, so deleting may need a
closer look): "Officials Demo" (`4aa9ca4d-0b8f-43a4-844d-cf8ff1b30ed0`) and its user `zz-demo-official@example.test`,
"Zz Desk Meet" (`e675a64b-6cfa-4422-817d-e4c5df98895f`), "Zz Desk Club" (`b6e11b1d-235f-43c4-be0d-f977ee402a49`),
"Zz Points Meet" (`175c5e56-e525-4fbe-b6e4-780182fa0f07`), "Zz Results Meet" (`8a5f1144-d1c1-48f1-8609-ad6f4ff66bfd`),
"Zz Big Club" (`0c17e745-b479-4ffa-89c8-41e383a097ee`) with "Zz Big Meet" (`40003db1-5184-45ea-b0cf-10ae76f1332a`): 1,251 athletes and 2,500 entries, for testing long lists.

## 4a. Earlier plan (2026-12-21 break)
- Sponsor tab LIVE 2026-12-21 (TODO.md entry 70): public Sponsor tab with logo, organizer's write-up, website,
  email, phone and Facebook/X/Instagram/LinkedIn links. Migration `20270113000000_sponsor_details` on dev and prod.
- Small-fixes batch DONE 2026-12-20 (TODO.md entry 60): relay-only runners on the bib list, bib CSV and console
  Participants list; printed later-round start lists show each athlete's mark in the round before with Q/q; coaches
  change a waiting relay team ("Change team" on the Register page, `edit_relay_team()`).
- Meet page extras DONE 2026-12-20 (TODO.md entry 62): sponsor logo (Edit page, shown in the public header and About)
  and a news feed (console News tab, public News tab once something is posted). Migration
  `20270109000000_meet_page_extras` on dev and prod (owner approved 2026-12-20; fingerprint identical).
- Age-group rule DONE 2026-12-20 (TODO.md entry 63): the day ages count on, per meet (31 December, first day, or
  own date). Migration `20270110000000_age_date` on dev and prod (owner approved 2026-12-20; fingerprint identical).
- Teams separate from clubs DONE 2026-12-20 (TODO.md entry 64), option A: the organizer makes the meet's teams on
  a new Teams tab and the Scoring tab can count teams instead of clubs. Migration `20270111000000_meet_teams` on dev
  and prod (owner approved 2026-12-20; fingerprint identical apart from an old dev-only service_role grant). Option B (athletes and coaches pick a team on the Register
  page) built 2026-12-21 (TODO.md entry 71); migration `20270114000000_team_on_registration` on dev and prod (owner
  approved 2026-12-21). Relay team requests carry a meet team too (TODO.md entry 73): migration
  `20270115000000_relay_meet_team` on dev and prod (owner approved 2026-12-21).
- Relay teams overview DONE 2026-12-21 (TODO.md entry 74): console Relays tab, read only, no migration.
- Standings are a medal table, no points (client's request, TODO.md entry 75): ranked by golds, then silvers, then bronzes;
  the Scoring tab only turns the medal table on or off. No migration. Custom points tables are dropped from the plan.
- Print/PDF for the medal table, schedule and all start lists at once (TODO.md entry 76). Staff-only console pages; the
  public site has no print buttons.
- Installable app and install notice (TODO.md entry 82) and offline reading of public meet pages (entry 83: `public/sw.js`, `lib/offline.ts`). Entering results offline and push notifications are not built.
- Sign-in redirect fix (TODO.md entry 77) and live results caching (entry 78): public pages of published meets share their
  data for 15 s (`lib/public-cache.ts`, `lib/share.ts`); drafts are never shared.
- "Start from a past competition" copies the age rule DONE 2026-12-21 (TODO.md entry 69). Migration
  `20270112000000_copy_age_rule` on dev and prod (owner approved 2026-12-21; function identical).
- Then (owner to pick): records extras; field-event extras; the timing build (needs the weekly usage reset).

## 4b. Earlier plan (2026-12-17 break; items 1 done, field events/records/check-in now done too)
1. **Roster comparison: DONE 2026-12-17** (read-only, owner signed in at admin.rosterathletics.com). Gap list below;
   suggested order (owner to confirm): quick wins → medium items → timing build.
   - **Quick wins (one batch):** per-meet Registration on/off and Check-in on/off switches; contact email/phone,
     street address, postal code; start and end time; race type; alternative search names; HLS stream URL on the
     public page; birthday / scratched / search visibility toggles; out-of-competition entrants; sponsor block
     (name, link, about, cover, logo).
   - **Medium:** BIB allocation (bulk bib numbers by rule; we only export bibs); Initial records (meet/national records
     per event and age group, flag record-breaking results); Jobs: PB/SB on entries for seeding (we only have our own
     round bests); "Use as template" (copy a meet's setup); Teams separate from clubs (men/women/mixed) with a Team
     competitions switch; age-group rules (default group, verification, licence check, auto assignment, profiles);
     additional affiliations (sponsor/university/military beside names, ordered); relay teams overview; competition
     Feed (news posts); custom point scoring tables (beyond our presets).
   - **Low / skip:** age grading factors (masters M35+); country codes admin list.
   - **Already have:** create/browse, details, events, event visibility, schedule, start lists, results, participants,
     clubs/athletes, scoring presets, PDFs (print pages), CSV import/export, per-competition permissions.
   - **How Roster does timing (input for item 2):** a "Timing system integration" block per meet (FinishLynx / ALGE /
     EagleEye export, TimeTronics export, export language, exclude DNS/SCR, which events, affiliation, event
     description format); an "Agent config" download (a sync agent on the timing laptop that watches the timing
     software folders, so no manual uploads; we did not download it); RACE RESULT chip timing for road races (Ubidium
     readers connect to rachip.io:443, organizer confirms devices, defines timing points/splits per event, maps devices
     to points, assigns chips to bibs; needs the client's RACE RESULT hardware and account).
2. **Then the timing system, "full force", the way Roster does it**, so the client can see how timing would work on
   EdgeTime (same approach as their reference platform). Today EdgeTime has FinishLynx (.evt/.ppl/.sch out, .lif in)
   and TimeTronics Argus (.par out, .txt in) file exchange on the console Timing tab (`lib/timing.ts`, `lib/argus.ts`,
   `components/competitions/timing-import.tsx`); confirm both at a real meet. Study how Roster handles timing first
   and propose the design to the owner (it may touch hardware: never invent hardware specs or camera capabilities).
3. **Payments: on hold** until the owner has met the client about how they want payments (Paystack/Flutterwave were
   the candidates). Do not start payments before that.
4. Check-in (was item 5 of the old list) is not dropped: bring it up after the Roster comparison if it is on the gap
   list.
Smaller open items: bests entered by hand (from other systems); hurdle heights and implement weights by age group
are not told apart for bests; the dev athlete account's old password does not match (ask the owner); Dashboard for an athlete
account and the live two-address Dashboard link not yet seen signed in.
Owner's standing preference: hand non-complex tasks to Sonnet 5.5 subagents at effort high; keep migrations, permission
logic and design-heavy work in the main session. Dev sign-ups are rate-limited by Supabase (a few confirmation emails
per hour). The owner allows typing dev passwords on the local dev server when he gives them in chat; never read them
from old scratchpad files.

## 5. How to work (owner's standing rules)
- **Ask before every push.** A push to `main` is a production deploy (Hostinger auto-build). Commit locally, report,
  ask "push?". Pushing without the owner's explicit yes was blocked before.
- **Migrations:** write `supabase/migrations/<timestamp>_<name>.sql` → apply to **dev** (`sdmoktbvviqkriynpelz`) →
  write and run a DB test in `supabase/tests/NNN_*.sql` on dev (execute_sql; each file rolls back; it must end with
  passed = total) → **ask the owner explicitly** → apply the identical SQL to **prod** (`qlnecpfnzbxvcvhbtwmb`) →
  compare `md5(pg_get_functiondef(...))` (or schema fingerprints) on both → only then push code that needs it.
  After a migration, add the function to `lib/supabase/database.types.ts` (hand-edit is fine) or regenerate.
- **Docs in the same commit as the work:** TODO.md handoff log (newest at top, numbered entries), this file,
  `docs/DATABASE.md` for migrations, `PROJECT.md` when scope changes.
- **Packages:** exact versions, published more than 7 days ago, `npm audit` at 0; prefer no new dependency.
- **Design:** distinctive, not templated; use the frontend-design and DesignFIT craft guidance. Brand: night
  `#0c1e30`, sprint `#009bff`, sprint-deep `#0068b8`, ice `#e6f4ff`, amber only on official results boards; Barlow
  italic headings, `font-display` for numbers. **Always show the country flag beside an athlete's name**
  (`components/ui/flag.tsx`), except in PDFs, which write the country (`printCountry`). Keep secondary lines under names short (they get crowded). Check every changed page
  in the browser at **375 px and about 1360 px** (no sideways scroll) before calling it done.
- **Ponytail mode:** off since 2026-12-26. The owner switches it with `/ponytail:ponytail lite|full|off`.
- **Privacy and safety:** never type real passwords; the owner signs in himself in the browser pane when needed.
  Do not read the scratchpad file with dev passwords, and do not set or reset passwords with SQL (both were refused
  before). Use fictional names in tests and demo data.
- **On "break":** update this file, commit and push (the owner's standing instruction for breaks).
- Use the owner's live organizer account only for what he asks (for example the demo meet), through the console UI.

## 6. Practical notes
- Local dev server: `.claude/launch.json` has `edgetime-dev` (`npm run dev`, port 3000); start it with the browser
  tool `preview_start` name `edgetime-dev`. Only one `next dev` can run from this folder. The dev session in the
  browser pane is signed in as the dev organizer; the public site on dev is at `http://localhost:3000/results/...`
  and console pages at `http://localhost:3000/competitions/...`.
- After adding a route, run `npx next typegen` or tsc fails on `PageProps<'/route'>`.
- **Hostinger build fails with "Failed to clone the repository":** a Hostinger hiccup, not the code. Rebuild the same
  commit with the Hostinger tool `hosting_nodejs_start-build` (username `u848605843`, domain `edgetime.ng`,
  node 24, app_type `next`, output `.next`, build_script `build`, package_manager `npm`, runtime `node`,
  source_type `git`, owner `officialryder1`, repository `edgetime`, branch `main`, installation_uuid
  `01a27074-29e8-7645-8596-f9ba888b4aa4`), then check `hosting_get-deployment`. Builds take about a minute.
- Browser automation in the console: element refs change after each form submit; find them again each time.
- Key files for recent work: public results `app/(public)/results/[id]/` (layout + tabs), console results
  `app/(app)/competitions/[id]/results/page.tsx`, console start lists `app/(app)/competitions/[id]/start-lists/page.tsx`,
  result rows `components/competitions/result-forms.tsx`, schedule checks `scheduleProblems` in `lib/events.ts`.

Then read `PROJECT.md`, `TODO.md` (detailed log), `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/DESIGN.md` and
`docs/REFERENCE-ORGANIZER-CONSOLE.md`.

---

# History (older notes, newest first)

**Where we stopped (break, 2026-12-16):** everything is pushed and live. Since the last break: public competition tabs (43), live-review fixes (44), console schedule warnings (45). Then, on prod through the owner's organizer account in the console:
- Abuja Open Championships 2027 timetable fixed at the owner's request: 100m Men U23 quarterfinals 14:02, semifinals 15:51, final Thu 17 Dec 17:30 (was semis before quarters and final on 18 Dec). Quarterfinals Q3, semifinals Q1 were left as they were; owner to check.
- **Demo meet for the client on prod:** "EdgeTime Demo Meet 2026" (`010b29fa-dab4-4f58-bf20-ef0c4af5b985`), public, https://edgetime.ng/results/010b29fa-dab4-4f58-bf20-ef0c4af5b985. 16 fictional athletes (8 women, 8 men; bibs 101–116) in Ryder Athletics Club's registry, new clubs Demo Sprint Academy (DSA) and Demo Track Club (DTC) plus existing Ryders; women's 100m heats (2×4, Q2+q2) → final, men's 100m final (one DNF), women's 4×100m relay (2 teams). All rounds official. About tab says the data is fictional. Approval switched to one person for this meet only. The owner's two real Ryders athletes were not entered. Remove or move back to draft once the client has seen it (ask the owner first).
- Small bug seen: the create-competition form pre-fills State "Abuja", so the console Overview shows "Abuja, Abuja" (the public About tab already removes the repeat).

**Entry 46 (after the break):** console place repeat fixed, relay runners get bibs (migration `20261227000000_relay_runner_bibs` on dev and prod), relay boards say Team, public round summary across heats. Entry 47: the same summary on the console Results page. Pushed.

**Entry 48:** personal and season bests on start lists and results (migration `20261228000000_round_bests` on dev and prod).

**Latest (2026-12-16, entry 45):** console Schedule warns about rounds outside the competition dates or timed before the round that feeds them (warnings only).

**Entry 44:** live-site review fixes (Sign in wrap, About place and one-day dates).

**Entry 43:** public competition page tabs (Results, Schedule, Events, Participants with search, About). Migration `20261226000000_public_participants` is on dev and prod (owner approved 2026-12-16; function definitions match, prod lacks only the known dev-only `service_role` grant).

**Where we stopped (break, 2026-12-16):** the UI redesign the owner asked for is finished and live on edgetime.ng (commits `ff9aac2`, `d957c86`, `ce01acc`, `c353224`, `7ac5da6`, `6d0a5c6`; nothing uncommitted). Last piece: banner upload on the competition edit page previews the banner in its two crops (2:1 cards, 4:1 competition page) with a clearer size hint. Not yet seen on live (needs the organizer login): the console changes, the athlete tab bar on a phone, the banner previews, and the dark "On now" card (Abuja meet starts 2026-12-17). Possible next steps: lighten the gradient over the photo in the landing page's closing section, a client-side preview of a banner before upload, then the product items listed in the session-end note below (bibs for relay-only runners, "Athlete" header on relay boards, coaches editing a waiting team) and clearing the video demo data on dev (ask the owner first).

# (earlier entry) UI pass 4

**Latest (2026-12-16, UI pass 4):** console working screens. Audit found them sound, so only touch ergonomics changed: scrolling single-row competition tabs on phones, 44px tap targets (`Button size="sm"` on phones, `.crumb` back links and `summary` padding in `globals.css`), download icon on the timing files. See `docs/DESIGN.md` ("Console working screens"). The redesign list from the owner's first request (homepage competitions, public results, console, athlete/auth, landing page) is now done.

**Latest (2026-12-16, UI pass 3):** rest of the landing page (`app/page.tsx`): how-it-works as a lane-line track, icons on audience / meet-day / roadmap items, photo band moved into the closing CTA, new footer. See `docs/DESIGN.md` ("Landing page, second pass"). Remaining redesign candidate: the console's working screens (entries, start lists, results entry, timing).

**Latest (2026-12-16, UI pass 2):** athlete and auth screens. The athlete header is now a client component with active states and, on phones, a fixed bottom tab bar (Feed, My athletes, Results, Profile); before this, My athletes and Results had no link on phones. Auth pages get a sprint-deep brand panel beside the form from 1024px (`app/(auth)/layout.tsx`). The Register page shows the competition banner. Details in `docs/DESIGN.md` ("Athlete and auth screens"). The console competitions list and overview were checked on dev this session. Remaining redesign candidates: the rest of the landing page (hero, how it works, timing, FAQ) and the console's working screens (entries, start lists, results entry, timing).

**Latest (2026-12-16, UI pass, commit `ff9aac2`, live on edgetime.ng):** owner asked for a UI/UX redesign with the `ui-ux-pro-max` skill, scope "evolve" (brand, tokens and type unchanged). Competitions are now cards with banner images: `components/competitions/competition-card.tsx` (`CompetitionCard`, `CARD_GRID`), used by `Fixtures` (home, athlete feed), `CompetitionList` (`/results`, console competitions page, organization page). No banner = blue track with lane lines and the white mark; date chip top-left; "On now" amber pill and dark card for live meets; cancelled is greyed. Public competition page has a banner header (name over the image, organizer and Register in a strip), the winner's row on a results board is tinted, the console overview shows the banner and programme tiles, and the competitions filter uses `Input`/`Select`. `lib/console.ts` and `lib/competition-access.ts` now also select `banner_path`/`country_code`. Rules are in `docs/DESIGN.md` ("Competition cards"). No database change. Checked live at about 600 px: cards and a real banner render, no console errors. **Not yet seen in a browser:** signed-in console pages, the card for a meet that is on now, 1440 px and 375 px on production. Many cards: the grid is `auto-fill` at 18rem (3 columns at laptop width); the home page caps at 6 upcoming and on phones shows the first 3 plus a "See all" link.
Owner observation: banners are the organizer's own upload and are cropped to 2:1, so a logo or portrait poster is cut off. A hint on the banner upload (use a wide 2:1 image) is a possible next step.


**Session end (2026-12-15, night):** client explainer video made and sent to the owner (Remotion project outside the repo: `../edgetime-video`, MP4 in `out/`, captions in `src/Tour.tsx`, `WALKTHROUGH.md`, `CLIENT-MESSAGE.md`). **Dev still holds the video's demo data** in competition `616be094-533c-43fc-88b7-daa192e1f66a` (Benin Open 2027): the organizer account's coach athletes (Amaka Obi, Funke Adeyemi, Zainab Musa, Ngozi Eze, Efe Okoro, Chidi Nwosu), their accepted registrations and the registry athletes/entries made on accept, relay teams Lagos Sprint Academy A and Edo Track Academy with members, the women's relay heat and its approved results, and the athlete_profile Tunde Bakare. Delete once the owner no longer needs new shots (ask first). The competition banner was set to null; its storage file remains. Next TODO: bibs for relay-only runners (Participants), public board header says "Athlete" for relays, coaches editing a waiting team.

**Latest (2026-12-15, entry 42):** console rows on Entries, Start lists and Results no longer collapse at laptop widths (one-line layout from 1280 px). No database change.

**Latest (2026-12-15, entry 41):** relays part 2. Coaches ask to enter relay teams of their athletes on the Register page ("Relay teams"); organizers accept them under "Requests to enter". Migration `20261225000000_relay_registration` is on dev and prod (owner approved 2026-12-15).

**Latest (2026-12-15, entry 40):** relays part 1. Organizers enter teams on the Entries page (team name, four runners and two reserves), seed them, enter their times, and the public board and timing files show them. Migration `20261224000000_relay_teams` is on dev and prod (owner approved 2026-12-15; 75 items match). Next: relays part 2 (coaches enter teams from the Register page), bibs for relay-only runners on the Participants page.

**Latest (2026-12-15, entry 36):** coaches enter their own athletes (`/my-athletes`, Register page "Entering as"), country flags wherever athletes are listed, and competition banners (upload on the competition edit page). Migration `20261223000000_coach_athletes_flags_banners` applied to prod with owner approval 2026-12-15; dev and prod match on 74 items except one comment line in register_for_events.

**Where we stopped (break, 2026-12-15):** everything below is live on edgetime.ng and nothing is uncommitted.
Latest: two hosts (athletes on edgetime.ng, organizers only on admin.edgetime.ng), Argus timing files, athlete
onboarding with demo terms, and athlete registration with organizer approval (migrations `20261221000000` and
`20261222000000` on dev and prod). Waiting on the owner: a live test of sign-up → onboarding → Register → organizer
accepts. Next: coaches and schools adding their own athletes, then fees and relays. Small open item: after onboarding
the athlete lands on the feed instead of returning to the registration page.

Start here in a new session, then read `PROJECT.md`, `TODO.md` (detailed log), `docs/ARCHITECTURE.md`,
`docs/DATABASE.md`, `docs/DESIGN.md` and `docs/REFERENCE-ORGANIZER-CONSOLE.md`.

## What EdgeTime is
An athletics meet-management platform for Nigeria (and beyond): organizations run competitions; athletes,
coaches and clubs enter; timing and results flow in with review and approval. The client's reference product is
Roster Athletics; their organizer console was reviewed read-only and summarized in
`docs/REFERENCE-ORGANIZER-CONSOLE.md` (scope only; EdgeTime keeps its own design).

## Stack and environments
- Next.js 16.5.1 (App Router, TypeScript strict, server actions), Supabase (Postgres 17, Auth, RLS), Tailwind 4 + shadcn copied by hand, lucide icons. Vitest, ESLint 9.
- Repo `C:\Users\HP\Documents\web development\claude\edgetime`, GitHub `officialryder1/edgetime`, branch `main`.
- **Deploy:** push to `main` → Hostinger auto-builds and serves https://edgetime.ng (Node 24). A push is a production deploy.
- **Supabase:** prod `qlnecpfnzbxvcvhbtwmb`, dev `sdmoktbvviqkriynpelz` (Frankfurt). `.env.local` points to dev.
- `npm run check` = lint + typecheck + unit tests. DB tests: `supabase/tests/*.sql`, run on **dev** with the Supabase connector's execute_sql (each rolls back).

## Owner's standing rules
1. Every package must be safe: exact versions, published more than 7 days ago, `npm audit` at 0. Prefer no new dependency.
2. Keep `PROJECT.md` and `TODO.md` updated in the same commit as the work.
3. Do not invent hardware specs or promise camera capabilities that are not confirmed.
4. Migrations: write file → apply to dev → test → **ask the owner** → apply the identical SQL to prod → compare schema fingerprints → then push code that depends on it (never push code before its prod migration).
5. Design: distinctive, not templated (frontend-design guidance); check pages at 375 px and 1440 px in the browser.
6. When asked "which is best", decide and say why.

## Done so far (all live on edgetime.ng)
- **Phase 0:** TypeScript, Node runtime on Hostinger, CI checks, security headers, two Supabase projects.
- **Identity and access:** sign-up, sign-in, password reset, account page, `proxy.ts` session handling (private prefixes `/account`, `/admin`, `/organizations`, `/competitions`). Profiles, organizations (verified by a platform admin), scoped roles in `role_assignments`, append-only `audit_log`. Owner is platform admin.
- **Platform admin** (`/admin`): verify organizations, grant/remove roles, readable audit log.
- **Organizations:** register, organization page with people, invitations by private link (copy/WhatsApp/email; 14 days, single use, token hashed), remove members (last admin protected).
- **Shell:** desktop sidebar with icons (lg+), header on phones; landing page reworked (visible Sign in, phone menu, timing journey, roadmap, FAQ).
- **Organizer console step 1, competitions** (commit `f1583ed`, fix `0a97d7a`):
  - Migration `20261215000000_competitions` on dev and prod (fingerprints identical); DB tests 20/20.
  - Competitions section on `/organizations/[id]`; create at `/organizations/[id]/competitions/new`; `/competitions/[id]` (status: draft / public / cancelled with publish, back to draft, cancel, restore); `/competitions/[id]/details` (every setting, delete draft; `/edit` redirects here).
  - Times are typed in venue local time and stored as UTC (`lib/competitions.ts`, unit-tested).
  - Rules in the database: members see drafts; public sees published ones of verified organizations; publishing needs a verified organization; org admins create and delete drafts; org admins and `competition_manager`s edit.

## Migrations (all applied to dev and prod)
`000000` harden RLS auto-enable · `000100` ensure RLS trigger · `000200` auth, roles, audit · `000300` FK indexes ·
`000400` admin user lookup · `000500` audit skips no-op updates · `000600` invitations · `20261215000000` competitions. · `20261215000100` events and schedule · `20261215000200` tidy competition policies. · `20261216000000` athletes, clubs, entries, bibs. · `20261217000000` start lists. · `20261218000000` results. · `20261219000000` public results. · `20261220000000` timing numbers. · `20261221000000` athlete profiles (dev and prod, owner approved 2026-12-15; fingerprints identical, 46 items). · `20261222000000` registrations (dev and prod, owner approved 2026-12-15; 44 items match except that dev also grants service_role execute on functions, a standing difference between the projects). · `20261223000000` coaches' athletes, countries, banners (dev and prod, owner approved 2026-12-15).

## Step 4b, results entry
Page `/competitions/[id]/results` (competition managers), actions `app/(app)/competitions/result-actions.ts`, forms `components/competitions/result-forms.tsx`, rules `lib/results.ts` (unit-tested), loaders `lib/rounds.ts` and `lib/round-results.ts`, rail `components/competitions/round-list.tsx`. Every save is a new revision; approval is two-person unless the competition switches it off; correcting official results needs a reason. Later rounds seed from official results on the start-lists page.

## Public results
`app/(public)/` (layout with `components/site/public-header.tsx`): `/results` lists published competitions, `/results/[id]` shows rounds and heats as results boards (`components/results/heat-board.tsx`, logic in `lib/results-board.ts`). Data only through `public_round_heats` and `public_round_progress`. `components/ui/live-refresh.tsx` refreshes every 30 s during the competition days.

## Home page feed
Under the hero: competitions on now and coming up (`components/site/fixtures.tsx`, `lib/fixtures.ts`), read with the cookie-less anon client `lib/supabase/public.ts`; `/` revalidates every 60 s. Because of that, the homepage `age` header no longer shows when a deploy finished: check a new route or new content instead.

## Timing files (FinishLynx)
Timing tab `/competitions/[id]/timing` (managers): downloads `lynx.evt`, `lynx.ppl`, `lynx.sch` (route `app/(app)/competitions/[id]/timing/[file]/route.ts`), then brings `.lif` results in two steps (`app/(app)/competitions/timing-actions.ts`, `components/competitions/timing-import.tsx`): check shows every result matched to the start list, save writes through `save_heat_results`. Formats and matching in `lib/timing.ts`, races in `lib/timing-races.ts`. Races are numbered event-round-heat: `competition_events.timing_number` (permanent), round by kind (heats 1, QF 2, SF 3, final 4, final B 5, qualification 6), heat number. The `.lif` layout is from public sources, not a vendor spec: check it against real files from the client's meets. Argus (`lib/argus.ts`, layout from the client's own sample files of 2026-12-15): start lists download as `argus-start-lists.zip`, one tab-separated `.par` per race named `NNN <race name> [event-round-heat].par` (lines: `bib (lane)` or bib, lane, `Last First  (Club)`, bib; LF), zip written by `lib/zip.ts` (stored, `zlib.crc32`, no dependency); results `.txt` (title line with the race name and wind `+x.x m/s` or `N/A m/s`, then Place/Lane/Time/ID/Name/Information; DNS rows have no place) are turned into the `.lif` shape so matching and saving are shared. The race comes from the `[event-round-heat]` key in the title or file name, so files from other software (e.g. Roster) are refused. Tests `tests/argus.test.ts`; the client's real results files all read cleanly (rows, DNS, `1:05.31`, race without lanes).

## Organizer console
Every signed-in page renders inside `components/console/console-shell.tsx` (from `app/(app)/layout.tsx`): night sidebar (`console-nav.tsx`), competition switcher (`competition-switcher.tsx`), Ctrl K search (`command-palette.tsx`), phone menu. Data from `lib/console.ts` (competitions the person runs; all of them for platform admins). Pages: `/competitions` Browse, `/competitions/new` organization picker. `CompetitionTabs` show on phones only. Two addresses: `lib/hosts.ts` + `proxy.ts`; with `CONSOLE_ORIGIN` set, console paths (account, admin, organizations, competitions, sign-in/up, password pages, invite, auth callback) are served only there and everything else only on `PUBLIC_SITE_ORIGIN`. Cookies are host-only, so sessions live on the console. Local test: set `CONSOLE_ORIGIN=http://admin.localhost:3000` and `PUBLIC_SITE_ORIGIN=http://site.localhost:3000` (Next rewrites redirects to plain `localhost`, so use `site.localhost`).

## Athlete side (public site) and who may use the console
Athletes and coaches sign up and sign in on edgetime.ng (`app/(athlete)`: `/feed` lists competitions on now and coming up, `/profile` their name and phone). First visit, or terms that changed: `/onboarding` (`app/(auth)/onboarding`) asks names, date of birth, Women/Men and an optional club or school, then shows the terms (`lib/terms.ts`, DEMO text until the client sends theirs; bump `TERMS_VERSION` to ask everyone again); "I agree" saves both in `athlete_profiles`. admin.edgetime.ng is for organizers only: its sign-in ("Organizer login") refuses accounts with no role assignment and signs them out, and console pages show `components/console/not-organizer.tsx` to any role-less session (`loadConsole().isOrganizer`). `/organizations/new` lives in the `(register)` group so any account can register an organization. Paths are split in `lib/hosts.ts` into console-only, shared (sign-in, password pages, `/auth`) and public; one sign-in covers both addresses (`authCookieOptions()`: parent-domain cookie named `sb-edgetime-auth-token`). Registration: the public competition page shows **Register** until `entries_close_at` (or the start); `/register/[id]` (`app/(athlete)/register`) lists only events that fit the athlete (`eligibility()` in `lib/athletes.ts`), sends a request, shows Waiting/Accepted/Declined with the organizer's note, and lets them withdraw a pending one. Organizers accept or decline on the competition's Entries page ("Requests to enter", `decideRegistration` in `entry-actions.ts`); accepting creates the registry athlete and an ordinary entry, so start lists, bibs and results need nothing new. Deadline field: competition edit form. Coaches, parents and schools keep their athletes under `/my-athletes` (`managed_athletes`) and pick who to enter on the Register page (`?for=<athlete>`); the organizer sees "Entered by their coach" and accepting creates the registry athlete once per organization. Flags: `components/ui/flag.tsx` with SVGs in `public/flags` (flag-icons 7.6.0, MIT). Banners: `lib/banners.ts`, `app/(app)/competitions/banner-actions.ts`, Storage bucket `competition-banners`. Next: fees and relays.

## Next
Coaches and schools adding their own athletes (see TODO). Then the features Roster has and EdgeTime lacks (see TODO), then PDF/CSV exports. Open items: the database already lets results officials and referees enter results, but the page is for managers only until a role-aware console exists; field-event attempt-by-attempt entry and high-jump/pole-vault progression are not built (one best mark per athlete for now).

## Step 3 (live)
Registry `/organizations/[id]/athletes` (+ `/[athleteId]`), competition tabs Entries and Participants (managers only). Actions: `app/(app)/organizations/[id]/athletes/actions.ts`, `app/(app)/competitions/entry-actions.ts`; rules in `lib/athletes.ts`; access in `lib/registry-access.ts`.
Step 2 is live: `/competitions/[id]/events` and `/competitions/[id]/schedule`.

Owner approved the order in `docs/REFERENCE-ORGANIZER-CONSOLE.md`:
1. ~~Competitions~~ (done)
2. ~~Events and schedule~~ (done): event catalogue (sprints, hurdles, relays, distance, race walk, steeplechase, road, cross country, jumps, throws, combined) per sex and age group; rounds (heat, semifinal, final, final A/B) with date/time; advancement rules Q (place) and q (time). Road-race profile shows only road/XC/trail events.
3. **Athletes, clubs, entries, bib numbers, participants list (live).** Later in this area: relay teams, CSV import of athletes, bib sheet/CSV export.
4. Start lists and seeding (**4a live**), then results entry (4b: wind, records, finished status, approval, next round from results).
5. Timing files: FinishLynx and TimeTronics Argus done (confirm both at a real meet).
6. Later: team scoring, announcements, PDFs, payments (last).

## Open items
- Email: Resend set up on 2026-12-15 (domain `edgetime.ng` verified; the app emails invitations when `RESEND_API_KEY` is set). Check that Supabase prod uses Resend as custom SMTP and Hostinger has `RESEND_API_KEY`.
- Granting competition-scoped roles (competition manager, results official, referee) from the UI.
- Option for organization members to see each other (today only admins see the people list).
- Leaked-password protection is off on prod (dashboard setting, owner's call).
- Known harmless dev/prod difference: on dev `service_role` also has EXECUTE on the public functions (project default privileges); the app never uses `service_role`. Leave it out when comparing fingerprints.
- Dev data for testing: organizer `organizer@devtest.edgetime.ng` (password only in the old session's scratchpad; do not reset it with SQL, ask the owner), organization "Benin Athletics Club" (verified) with one published competition.
- `.claude/launch.json` (local dev server config) is untracked on purpose.
