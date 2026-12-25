// The Requests table: every request to enter a meet, searched, filtered, sorted and saved as a spreadsheet file.
import type { AthleteSex } from '@/lib/athletes'
import { csvFile } from '@/lib/csv-export'

export type RequestStatus = 'pending' | 'accepted' | 'declined'
export type RequestRow = {
  id: string
  status: RequestStatus
  /** "Ada OKON", or the relay team's name. */
  name: string
  sortName: string
  /** Null for a relay team. */
  sex: AthleteSex | null
  countryCode: string | null
  photo: string | null
  born: string | null
  club: string | null
  /** A relay team's runners in running order, reserves last. */
  runners: { name: string; sex: AthleteSex | null }[]
  byCoach: boolean
  team: string | null
  eventId: string
  event: string
  pb: string | null
  sb: string | null
  seed: string | null
  /** Against the event's entry standard: "Below the entry standard (12.50 or faster)". Null when met or when there is none. */
  below: string | null
  askedAt: string
  asked: string
  note: string | null
  /** What became of an accepted request's entry since. */
  entry: 'scratched' | 'removed' | null
}

export const REQUEST_STATUS: Record<RequestStatus, string> = { pending: 'Waiting', accepted: 'Accepted', declined: 'Declined' }
export const REQUEST_SORTS = { first: 'First asked', last: 'Last asked', name: 'Name', event: 'Event' } as const
export type RequestSort = keyof typeof REQUEST_SORTS
export type RequestFilter = { search: string; status: RequestStatus | ''; event: string; club: string; standard: '' | 'met' | 'below'; sort: RequestSort }

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

/** Rows arrive in event order; every typed word must be somewhere in the name, club, runners or team. */
export function filterRequests(rows: RequestRow[], f: RequestFilter): RequestRow[] {
  const words = fold(f.search).split(/\s+/).filter(Boolean)
  const list = rows.filter((r) => {
    if ((f.status && r.status !== f.status) || (f.event && r.eventId !== f.event) || (f.club && r.club !== f.club)) return false
    if (f.standard && (f.standard === 'below') !== (r.below !== null)) return false
    const text = fold([r.name, r.club, r.team, ...r.runners.map((x) => x.name)].join(' '))
    return words.every((w) => text.includes(w))
  })
  if (f.sort === 'name') return list.sort((a, b) => a.sortName.localeCompare(b.sortName))
  if (f.sort === 'first') return list.sort((a, b) => a.askedAt.localeCompare(b.askedAt))
  if (f.sort === 'last') return list.sort((a, b) => b.askedAt.localeCompare(a.askedAt))
  return list
}

export function requestsCsv(rows: RequestRow[]): string {
  return csvFile([
    ['name', 'sex', 'born', 'country', 'club', 'runners', 'team', 'event', 'personal best', 'season best', 'seed mark', 'entry standard', 'asked', 'status', 'reason'],
    ...rows.map((r) => [
      r.name,
      r.sex,
      r.born,
      r.countryCode,
      r.club,
      r.runners.map((x) => x.name).join('; '),
      r.team,
      r.event,
      r.pb,
      r.sb,
      r.seed,
      r.below,
      r.asked,
      `${REQUEST_STATUS[r.status]}${r.entry ? `, entry ${r.entry}` : ''}`,
      r.note,
    ]),
  ])
}
