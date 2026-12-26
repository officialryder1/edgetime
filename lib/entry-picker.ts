// Who an organizer can add to an event: people who registered for the meet first, then the rest of the
// organization's list. A search adds everyone else registered on EdgeTime (search_athletes).
import { listName, type AthleteSex } from '@/lib/athletes'

export type PickerGroup = 'event' | 'meet' | 'others' | 'edgetime'

/** `value` is what the form sends: an athlete's id, or managed:<id> / account:<id> for someone not on the list yet. */
export type PickerAthlete = {
  value: string
  name: string
  /** Last name first, for the order. */
  sortName: string
  sex: AthleteSex
  club: string | null
  /** The club's full name, when `club` is a short one. */
  clubName?: string | null
  born: number | null
  countryCode: string | null
  group: PickerGroup
  photo?: string
  /** Who added them to the list by hand; none for someone with an account or a coach. */
  addedBy?: string
}

type Details = { first_name: string; last_name: string; sex: AthleteSex; date_of_birth: string | null; club?: string | null; country_code: string | null }

/** Someone with a request in this meet that was not declined. `key` is managed:<id> or account:<id>. */
export type Registered = { key: string; askedEvent: boolean; details: Details | null; photo?: string }

export type ListedAthlete = Details & {
  id: string
  user_id: string | null
  managed_athlete_id: string | null
  clubName?: string | null
  photo?: string
  addedBy?: string
}

const ORDER: Record<PickerGroup, number> = { event: 0, meet: 1, others: 2, edgetime: 3 }

const birthYear = (date: string | null) => (date ? Number(date.slice(0, 4)) : null)

export function pickerAthletes({
  listed,
  registered,
  enteredHere,
  enteredInMeet,
  fits,
}: {
  listed: ListedAthlete[]
  registered: Registered[]
  /** Athlete ids already in this event. */
  enteredHere: Set<string>
  /** Athlete ids in any event of the meet. */
  enteredInMeet: Set<string>
  fits: (a: { sex: AthleteSex; dateOfBirth: string | null }) => boolean
}): PickerAthlete[] {
  // One person can have several requests: any waiting one for this event counts, and any that carries the details.
  const people = new Map<string, Registered>()
  for (const r of registered) {
    const seen = people.get(r.key)
    people.set(r.key, { key: r.key, askedEvent: r.askedEvent || Boolean(seen?.askedEvent), details: r.details ?? seen?.details ?? null, photo: r.photo ?? seen?.photo })
  }

  const list: PickerAthlete[] = []
  for (const a of listed) {
    const key = a.managed_athlete_id ? `managed:${a.managed_athlete_id}` : a.user_id ? `account:${a.user_id}` : ''
    const person = people.get(key)
    people.delete(key)
    if (enteredHere.has(a.id) || !fits({ sex: a.sex, dateOfBirth: a.date_of_birth })) continue
    list.push({
      value: a.id,
      name: listName(a.first_name, a.last_name),
      sortName: `${a.last_name} ${a.first_name}`,
      sex: a.sex,
      club: a.club || person?.details?.club || null,
      clubName: a.clubName,
      born: birthYear(a.date_of_birth),
      countryCode: a.country_code,
      group: person?.askedEvent ? 'event' : person || enteredInMeet.has(a.id) ? 'meet' : 'others',
      photo: a.photo,
      addedBy: a.addedBy,
    })
  }
  for (const { key, details: d, askedEvent, photo } of people.values()) {
    if (!d || !fits({ sex: d.sex, dateOfBirth: d.date_of_birth })) continue
    list.push({
      value: key,
      name: listName(d.first_name, d.last_name),
      sortName: `${d.last_name} ${d.first_name}`,
      sex: d.sex,
      club: d.club || null,
      born: birthYear(d.date_of_birth),
      countryCode: d.country_code,
      group: askedEvent ? 'event' : 'meet',
      photo,
    })
  }
  return list.sort((a, b) => ORDER[a.group] - ORDER[b.group] || a.sortName.localeCompare(b.sortName))
}
