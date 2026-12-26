// The Check-in page: when check-in opens and closes for an event, and the lists by event and by athlete.
import type { AthleteSex } from '@/lib/athletes'
import type { EventCategory } from '@/lib/events'

const MINUTE = 60_000

export type CheckMark = 'in' | 'absent'
export const checkMark = (e: { checked_in_at: string | null; absent_at: string | null }): CheckMark | null => (e.checked_in_at ? 'in' : e.absent_at ? 'absent' : null)

export type CheckInEvent = {
  id: string
  category: EventCategory
  label: string
  /** The first round's start, in milliseconds; null when the schedule has none yet. */
  start: number | null
  /** Minutes before the start, as mark_check_in in the database reads them. */
  opens: number | null
  closes: number | null
  /** "Sat, 24 Jan 2027", in the meet's own time zone. */
  day: string | null
  startTime: string | null
  opensText: string | null
  closesText: string | null
  /** When the call room saved this event, everyone marked; null when it has not, or a mark changed since. */
  savedText: string | null
}

export type CheckInEntry = {
  id: string
  eventId: string
  /** The athlete, or the entry itself for a relay team. */
  personId: string
  name: string
  detail: string | null
  /** Null for a relay team: `detail` then holds its runners. */
  club: string | null
  countryCode: string | null
  sex: AthleteSex | null
  photo: string | null
  bib: number | null
  scratched: boolean
  mark: CheckMark | null
}

export type CheckInFilter = { search: string; day: string; club: string; sort: 'start' | 'close' | 'list' }

export const opensAt = (e: Pick<CheckInEvent, 'start' | 'opens'>) => (e.start === null || e.opens === null ? null : e.start - e.opens * MINUTE)
export const closesAt = (e: Pick<CheckInEvent, 'start' | 'closes'>) => (e.start === null || e.closes === null ? null : e.start - e.closes * MINUTE)

/** Null when the event has no check-in times: then athletes can be checked in at any time. */
export function checkInState(e: Pick<CheckInEvent, 'start' | 'opens' | 'closes'>, now: number): 'early' | 'open' | 'closed' | null {
  const [from, to] = [opensAt(e), closesAt(e)]
  if (from === null && to === null) return null
  if (from !== null && now < from) return 'early'
  return to !== null && now >= to ? 'closed' : 'open'
}

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

/** A number finds that bib; words must all be in the name, club or runners. */
export function findEntries(entries: CheckInEntry[], events: CheckInEvent[], f: CheckInFilter): CheckInEntry[] {
  const typed = fold(f.search.trim())
  const words = typed.split(/\s+/).filter(Boolean)
  const days = new Map(events.map((e) => [e.id, e.day]))
  return entries.filter((p) => {
    if ((f.club && p.club !== f.club) || (f.day && days.get(p.eventId) !== f.day)) return false
    const text = fold(`${p.name} ${p.detail ?? ''}`)
    return String(p.bib ?? '') === typed || words.every((w) => text.includes(w))
  })
}

/** Events arrive in programme order and keep it where the times are equal; those without a time go last. */
export function sortEvents<T extends CheckInEvent>(events: T[], sort: CheckInFilter['sort']): T[] {
  if (sort === 'list') return events
  const time = (e: CheckInEvent) => (sort === 'start' ? e.start : closesAt(e)) ?? Number.MAX_SAFE_INTEGER
  return [...events].sort((a, b) => time(a) - time(b))
}

export type CheckInPerson = { id: string; entries: CheckInEntry[] }

/** One row per athlete or team with their events in start order. `list` sorts by bib, then name; otherwise by their first event. */
export function byPerson(entries: CheckInEntry[], events: CheckInEvent[], sort: CheckInFilter['sort']): CheckInPerson[] {
  const place = new Map(sortEvents(events, sort === 'list' ? 'start' : sort).map((e, i) => [e.id, i]))
  const people = new Map<string, CheckInEntry[]>()
  for (const e of entries) people.set(e.personId, [...(people.get(e.personId) ?? []), e])
  const at = (e: CheckInEntry) => place.get(e.eventId) ?? events.length
  const name = (a: CheckInEntry, b: CheckInEntry) => (a.bib ?? 99999) - (b.bib ?? 99999) || a.name.localeCompare(b.name)
  return [...people]
    .map(([id, list]) => ({ id, entries: list.sort((a, b) => at(a) - at(b)) }))
    .sort((a, b) => (sort === 'list' ? 0 : at(a.entries[0]!) - at(b.entries[0]!)) || name(a.entries[0]!, b.entries[0]!))
}
