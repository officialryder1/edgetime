// Labels and rules for events, age groups and rounds. The database enforces the same rules
// (migration 20261215000100_events_schedule).
import { type CompetitionProfile, PROFILE_LABEL } from '@/lib/competitions'
import type { Enums } from '@/lib/supabase/database.types'

export type EventCategory = Enums<'event_category'>
export type EventSex = Enums<'event_sex'>
export type RoundKind = Enums<'round_kind'>

/** Groups in the order an organizer reads a programme: track first, then road, then field. */
export const CATEGORIES: { value: EventCategory; label: string }[] = [
  { value: 'sprint', label: 'Sprints' },
  { value: 'hurdles', label: 'Hurdles' },
  { value: 'middle_distance', label: 'Middle distance' },
  { value: 'long_distance', label: 'Long distance' },
  { value: 'steeplechase', label: 'Steeplechase' },
  { value: 'race_walk', label: 'Race walks' },
  { value: 'relay', label: 'Relays' },
  { value: 'road', label: 'Road' },
  { value: 'cross_country', label: 'Cross country' },
  { value: 'trail', label: 'Trail' },
  { value: 'fell', label: 'Hill races' },
  { value: 'jump', label: 'Jumps' },
  { value: 'throw', label: 'Throws' },
  { value: 'combined', label: 'Combined events' },
  { value: 'test', label: 'Test events' },
]

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<EventCategory, string>
const CATEGORY_ORDER = new Map(CATEGORIES.map((c, i) => [c.value, i]))
export function categoryOrder(c: EventCategory): number {
  return CATEGORY_ORDER.get(c) ?? 99
}

export const SEXES: { value: EventSex; label: string }[] = [
  { value: 'women', label: 'Women' },
  { value: 'men', label: 'Men' },
  { value: 'mixed', label: 'Mixed' },
]
export const SEX_LABEL: Record<EventSex, string> = { women: 'Women', men: 'Men', mixed: 'Mixed' }

/** Whether an event can be held for this gender: some are for one only, and combined events are never mixed. Mirrors private.guard_competition_event. */
export function eventAllowed(def: { category: EventCategory; only_sex: EventSex | null }, sex: EventSex): boolean {
  return def.only_sex ? def.only_sex === sex : !(sex === 'mixed' && def.category === 'combined')
}

/** The kinds of event an organizer picks from on the Events page, in reading order. `eventGroup` says which one an event is in. */
export const PROGRAMME = [
  {
    label: 'Sprint',
    groups: [
      { id: 'flat', label: 'Flat' },
      { id: 'hurdles', label: 'Hurdles' },
      { id: 'sprint_relay', label: 'Relays' },
    ],
  },
  {
    label: 'Distance',
    groups: [
      { id: 'track', label: 'Track' },
      { id: 'steeplechase', label: 'Steeplechase' },
      { id: 'track_relay', label: 'Relays (track)' },
      { id: 'track_walk', label: 'Race walk (track)' },
      { id: 'road', label: 'Road race' },
      { id: 'road_walk', label: 'Race walk (road)' },
      { id: 'road_relay', label: 'Relays (road)' },
      { id: 'cross_country', label: 'Cross country' },
      { id: 'trail', label: 'Trail' },
      { id: 'fell', label: 'Hill race' },
    ],
  },
  {
    label: 'Field',
    groups: [
      { id: 'jump', label: 'Jumps' },
      { id: 'throw', label: 'Throws' },
    ],
  },
  {
    label: 'Other',
    groups: [
      { id: 'combined', label: 'Combined events' },
      { id: 'test', label: 'Test events' },
    ],
  },
] as const
type Grouped = { category: EventCategory; uses_lanes: boolean; road_race_profile: boolean; sport: CompetitionProfile; discipline: string | null }

/** PROGRAMME, then one section per other sport in `defs`, with its disciplines in catalogue order. */
export function programmeOf(defs: Grouped[]): { label: string; groups: { id: string; label: string }[] }[] {
  const sports = Map.groupBy(defs.filter((d) => d.discipline), (d) => d.sport)
  return [
    ...PROGRAMME.map((s) => ({ label: s.label, groups: [...s.groups] })),
    ...[...sports].map(([sport, list]) => ({
      label: PROFILE_LABEL[sport],
      groups: [...new Map(list.map((d) => [eventGroup(d), { id: eventGroup(d), label: d.discipline! }])).values()],
    })),
  ]
}

export function eventGroup(def: Grouped): string {
  // Used as an element id, so without spaces.
  if (def.discipline) return `${def.sport}-${def.discipline}`.replace(/[^A-Za-z]+/g, '-')
  switch (def.category) {
    case 'sprint':
      return 'flat'
    case 'middle_distance':
    case 'long_distance':
      return 'track'
    case 'race_walk':
      return def.road_race_profile ? 'road_walk' : 'track_walk'
    case 'relay':
      return def.road_race_profile ? 'road_relay' : def.uses_lanes ? 'sprint_relay' : 'track_relay'
    default:
      return def.category
  }
}

// What fits a hall, besides the short track events: the straight up to 60m, the jumps, and throws that do not fly far.
const IN_A_HALL = new Set(
  `10m 20m 25m 30m 40m 50m 55m 60m 60mWC 60mFR 40mH 50mH 55mH 60mH 4x40m 4x50m 4x60m 4x1lap 4x2laps DMR
  HJ SHJ PV LJ LJZ SLJ TJ TJZ STJ SP SPS WT MBT Pen
  Fly10m Fly20m Fly30m Fly40m Stand10m Stand20m Stand30m Stand40m 40yd SJ3A SJ3S SJ3D SJ5A SJ5S SJ5D SJ10A SJ10S JumpReach UFSP OBSP StSP`.split(/\s+/),
)
/** Whether a track and field event belongs to an indoor or an outdoor meet. Short track codes end in "sh" and are indoor only. */
export const fitsSetting = (code: string, indoor: boolean): boolean => (code.endsWith('sh') ? indoor : !indoor || IN_A_HALL.has(code))

export function isSex(v: string): v is EventSex {
  return v === 'men' || v === 'women' || v === 'mixed'
}

type ProgrammeEvent = {
  sex: EventSex
  age_groups: { sort_order: number } | null
  event_definitions: { category: EventCategory; sort_order: number } | null
}

/** Where an event comes in the programme: category, event, age group (events without one first), then women, men, mixed. */
export function eventKey(e: ProgrammeEvent): number[] {
  const def = e.event_definitions
  return [def ? categoryOrder(def.category) : 99, def?.sort_order ?? 0, e.age_groups?.sort_order ?? -1, SEXES.findIndex((s) => s.value === e.sex)]
}
export function compareKeys(a: number[], b: number[]): number {
  return a.reduce((d, v, i) => d || v - b[i]!, 0)
}
export function compareEvents(a: ProgrammeEvent, b: ProgrammeEvent): number {
  return compareKeys(eventKey(a), eventKey(b))
}

/** Rounds in running order; the schedule and each event list them this way. `old`: kept for meets that have it, not offered for new rounds. */
export const ROUNDS: { value: RoundKind; label: string; old?: true }[] = [
  { value: 'qualification', label: 'Preliminaries' },
  { value: 'heat', label: 'Heats' },
  { value: 'quarterfinal', label: 'Quarterfinals', old: true },
  { value: 'semifinal', label: 'Semi-final' },
  { value: 'final_b', label: 'Finals', old: true },
  { value: 'final', label: 'Final' },
]
export const ROUND_LABEL = { ...Object.fromEntries(ROUNDS.map((r) => [r.value, r.label])), part: 'Event' } as Record<RoundKind, string>
const ROUND_ORDER = new Map(ROUNDS.map((r, i) => [r.value, i]))
/** `part`: which event of a decathlon or heptathlon it is; those come first, in their own order. */
export function roundOrder(k: RoundKind, part: number | null = null): number {
  return part !== null ? part - 100 : ROUND_ORDER.get(k) ?? 99
}
export function isRoundKind(v: string): v is RoundKind {
  return ROUND_ORDER.has(v as RoundKind)
}
/** How a race is timed. Mirrors the check on event_rounds.timing. */
export type RoundTiming = 'hand' | 'fat'
export const TIMINGS: { value: RoundTiming; label: string; hint: string }[] = [
  { value: 'hand', label: 'Hand timing', hint: 'Type the times yourself' },
  { value: 'fat', label: 'F.A.T.', hint: 'Electronic timing' },
]
/** A round's own title, shown instead of the event's name. Mirrors the check on event_rounds.title. */
export const ROUND_TITLE_MAX = 60

/** Finals decide places; only earlier rounds send athletes on. */
export function roundAdvances(k: RoundKind): boolean {
  return k !== 'final' && k !== 'final_b' && k !== 'part'
}

/** Common age groups. Ages count on the meet's age date (31 December by default, as World Athletics does). */
export const AGE_GROUP_PRESETS: { name: string; minAge: number | null; maxAge: number | null }[] = [
  { name: 'U12', minAge: null, maxAge: 11 },
  { name: 'U14', minAge: null, maxAge: 13 },
  { name: 'U16', minAge: null, maxAge: 15 },
  { name: 'U18', minAge: null, maxAge: 17 },
  { name: 'U20', minAge: null, maxAge: 19 },
  { name: 'Senior', minAge: null, maxAge: null },
  { name: 'Masters 35+', minAge: 35, maxAge: null },
]

/** How a meet counts ages (competitions.age_counted). */
export type AgeRule = 'year_end' | 'first_day' | 'date'
export const AGE_RULES: { value: AgeRule; label: string; hint: string }[] = [
  { value: 'year_end', label: '31 December of the meet’s year', hint: 'World Athletics rule. An athlete born in 2009 counts as 18 all year in 2027.' },
  { value: 'first_day', label: 'The meet’s first day', hint: 'Their real age on the day the meet starts. Often used by schools.' },
  { value: 'date', label: 'A date you choose', hint: 'A cut-off date, for example one set by your league or school board.' },
]

/** The date a meet counts ages on (YYYY-MM-DD). Mirrors private.age_date. */
export function ageDate(c: { age_counted: string; age_date: string | null; starts_at: string; timezone: string }): string {
  const firstDay = new Intl.DateTimeFormat('en-CA', { timeZone: c.timezone }).format(new Date(c.starts_at))
  if (c.age_counted === 'first_day') return firstDay
  if (c.age_counted === 'date' && c.age_date) return c.age_date
  return `${firstDay.slice(0, 4)}-12-31`
}

/** Whole years completed on `on` (both YYYY-MM-DD), like Postgres age(). On 31 December: year minus birth year. */
export function ageOn(dateOfBirth: string, on: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number)
  const [y, m, d] = on.split('-').map(Number)
  return y! - by! - (m! < bm! || (m === bm && d! < bd!) ? 1 : 0)
}

/** "31 December 2027". */
export function ageDayLabel(on: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${on}T00:00:00Z`))
}

/** "19 or younger", "35 or older", "Any age": an age group's range, without the date it is counted on. */
export function describeAgeRange(minAge: number | null, maxAge: number | null): string {
  if (minAge === null && maxAge === null) return 'Any age'
  if (minAge === null) return `${maxAge} or younger`
  if (maxAge === null) return `${minAge} or older`
  return `${minAge} to ${maxAge}`
}

function yearsBefore(on: string, years: number, plusDays = 0): string {
  const t = new Date(`${on}T00:00:00Z`)
  t.setUTCFullYear(t.getUTCFullYear() - years)
  t.setUTCDate(t.getUTCDate() + plusDays)
  return t.toISOString().slice(0, 10)
}

const shortDay = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

/**
 * "Born 2007 or later": who an age group admits when ages count on `on` (YYYY-MM-DD). On 31 December that is whole
 * birth years; on any other date it is a birth-date range, e.g. "Born 7 Mar 2009 or later".
 */
export function bornIn(minAge: number | null, maxAge: number | null, on: string): string {
  if (minAge === null && maxAge === null) return 'Any age'
  if (on.endsWith('-12-31')) {
    const year = Number(on.slice(0, 4))
    if (minAge === null) return `Born ${year - maxAge!} or later`
    if (maxAge === null) return `Born ${year - minAge} or earlier`
    return `Born ${year - maxAge} to ${year - minAge}`
  }
  // At most maxAge on `on`: born after the day maxAge + 1 years before it. At least minAge: born on or before minAge years before.
  const from = maxAge === null ? null : shortDay(yearsBefore(on, maxAge + 1, 1))
  const to = minAge === null ? null : shortDay(yearsBefore(on, minAge))
  if (!to) return `Born ${from} or later`
  if (!from) return `Born ${to} or earlier`
  return `Born ${from} to ${to}`
}

/** "Women, U20": who an event is for. Events made before age groups were required have none: "Women". */
export function eventFor(sex: EventSex, ageGroup: string | null): string {
  return ageGroup ? `${SEX_LABEL[sex]}, ${ageGroup}` : SEX_LABEL[sex]
}

/** Q and q fields: empty, or a whole number from 1 to 99. Returns undefined for invalid input. */
export function parseAdvance(raw: string): number | null | undefined {
  if (raw === '') return null
  if (!/^\d{1,2}$/.test(raw)) return undefined
  const n = Number(raw)
  return n >= 1 && n <= 99 ? n : undefined
}

/** "Q 3 + q 2": the advancement rule as officials write it. */
export function advanceRule(place: number | null, time: number | null): string | null {
  const parts = [place ? `Q ${place}` : null, time ? `q ${time}` : null].filter(Boolean)
  return parts.length ? parts.join(' + ') : null
}

export const AGE_GROUP_NAME_MAX = 40

export function validateAgeGroup(name: string, minRaw: string, maxRaw: string):
  | { ok: true; name: string; minAge: number | null; maxAge: number | null }
  | { ok: false; fieldErrors: Partial<Record<'name' | 'minAge' | 'maxAge', string>> } {
  const errors: Partial<Record<'name' | 'minAge' | 'maxAge', string>> = {}
  const age = (raw: string) => (raw === '' ? null : /^\d{1,3}$/.test(raw) && Number(raw) <= 120 ? Number(raw) : undefined)
  const minAge = age(minRaw)
  const maxAge = age(maxRaw)
  if (!name) errors.name = 'Give the age group a name, for example U18.'
  else if (name.length > AGE_GROUP_NAME_MAX) errors.name = `Use at most ${AGE_GROUP_NAME_MAX} characters.`
  if (minAge === undefined) errors.minAge = 'Enter an age in whole years, or leave it empty.'
  if (maxAge === undefined) errors.maxAge = 'Enter an age in whole years, or leave it empty.'
  if (typeof minAge === 'number' && typeof maxAge === 'number' && minAge > maxAge) {
    errors.maxAge = 'The oldest age must be at least the youngest.'
  }
  if (Object.keys(errors).length || minAge === undefined || maxAge === undefined) return { ok: false, fieldErrors: errors }
  return { ok: true, name, minAge, maxAge }
}

export type TimedRound = { id: string; eventId: string; kind: RoundKind; startsAt: string | null }

/**
 * What an organizer should look at in their timetable, by round id: a round outside the competition's dates, or one
 * timed no later than a round that feeds it (semifinals before quarterfinals). Warnings only; saving is never blocked.
 */
export function scheduleProblems(rounds: TimedRound[], competition: { starts_at: string; ends_at: string }) {
  const problems = new Map<string, string[]>()
  const start = Date.parse(competition.starts_at)
  const end = Date.parse(competition.ends_at)
  for (const r of rounds) {
    if (!r.startsAt) continue
    const at = Date.parse(r.startsAt)
    const found: string[] = []
    if (at < start || at > end) found.push('Outside the competition’s dates and times.')
    // An extra final (final_b) does not feed the final, so only rounds that send athletes on count.
    const feeder = rounds
      .filter((f) => f.eventId === r.eventId && f.startsAt && roundAdvances(f.kind) && roundOrder(f.kind) < roundOrder(r.kind) && Date.parse(f.startsAt) >= at)
      .sort((a, b) => roundOrder(b.kind) - roundOrder(a.kind))[0]
    if (feeder) found.push(`Starts no later than the ${ROUND_LABEL[feeder.kind].toLowerCase()}, which must run first.`)
    if (found.length) problems.set(r.id, found)
  }
  return problems
}
