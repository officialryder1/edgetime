// Labels and rules for clubs, athletes, entries and bibs. The database enforces the same rules
// (migration 20261216000000_athletes_entries); these give the organizer a clear message first.
import { clubError } from '@/lib/clubs'
import type { Enums } from '@/lib/supabase/database.types'
import { ageDayLabel, ageOn, type EventSex } from '@/lib/events'

export type AthleteSex = Enums<'athlete_sex'>
export type EntryStatus = Enums<'entry_status'>

export const ATHLETE_SEXES: { value: AthleteSex; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
]
export const ATHLETE_SEX_LABEL: Record<AthleteSex, string> = { female: 'Female', male: 'Male' }

/** The colour of an athlete's name, so organizers see at a glance who is a woman (pink) or a man (blue). Teams have none. */
export function nameColor(sex: AthleteSex | null | undefined): string | undefined {
  return sex ? (sex === 'female' ? 'text-women' : 'text-men') : undefined
}

/** Who an event is for, as an athlete's sex; null for mixed events, which take both. */
export function eventAthleteSex(sex: EventSex | undefined): AthleteSex | null {
  return sex === 'women' ? 'female' : sex === 'men' ? 'male' : null
}

export function isAthleteSex(v: string): v is AthleteSex {
  return v === 'female' || v === 'male'
}

export const NAME_MAX = 60
export const CLUB_SHORT_MAX = 12
export const BIB_MAX = 99999

/** Collapses inner spaces and trims, so "  Ada   Okafor " is stored as "Ada Okafor". */
export function tidy(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** The surname: the final word, with joining words before it ("van Niekerk"). */
const SURNAME = /(?:^|\s)(?:(?:al|bin|da|de|del|della|den|der|di|dos|du|el|ibn|la|le|st|van|von)\s+)*\S+$/i

/** "Ada Grace OKAFOR": how every name is shown, whatever way it was typed. Middle names are often typed with the
    last name, so only the surname is in capitals. Must stay equal to private.list_name. */
export function listName(first: string, last: string): string {
  const at = last.search(SURNAME)
  const given = tidy(`${first} ${last.slice(0, at)}`).toLocaleLowerCase('en').replace(/(^|[\s'’-])\p{L}/gu, (c) => c.toLocaleUpperCase('en'))
  return `${given} ${last.slice(at).trim().toLocaleUpperCase('en')}`.trim()
}

export type Eligibility = { ok: true } | { ok: false; reason: string }

/** Can this athlete take part in an event, ages counted on `ageOnDate` (see ageDate)? Mirrors private.entry_problem. */
export function eligibility(
  athlete: { sex: AthleteSex; dateOfBirth: string | null },
  event: { sex: EventSex; isRelay: boolean; minAge: number | null; maxAge: number | null; hasAgeGroup: boolean },
  ageOnDate: string,
): Eligibility {
  // Relay members are checked as single athletes (isRelay false); a relay itself takes teams.
  if (event.isRelay) return { ok: false, reason: 'Relays take teams.' }
  if ((event.sex === 'women' && athlete.sex !== 'female') || (event.sex === 'men' && athlete.sex !== 'male')) {
    return { ok: false, reason: `This event is for ${event.sex}.` }
  }
  if (event.hasAgeGroup && (event.minAge !== null || event.maxAge !== null)) {
    if (!athlete.dateOfBirth) return { ok: false, reason: 'Needs a date of birth for this age group.' }
    const age = ageOn(athlete.dateOfBirth, ageOnDate)
    const when = ageDayLabel(ageOnDate)
    if (event.minAge !== null && age < event.minAge) return { ok: false, reason: `Too young (${age} on ${when}).` }
    if (event.maxAge !== null && age > event.maxAge) return { ok: false, reason: `Too old (${age} on ${when}).` }
  }
  return { ok: true }
}

/** A relay team: four legs in running order, then two reserves. */
export const RELAY_LEGS = ['Leg 1', 'Leg 2', 'Leg 3', 'Leg 4', 'Reserve', 'Reserve'] as const
export const TEAM_NAME_MAX = 60

/** Entry marks as officials write them: 10.45, 1:52.30, 2:10:05, 7.82, 8234. Same pattern as the database. */
export const ENTRY_MARK = /^[0-9]{1,5}(:[0-9]{2}){0,2}(\.[0-9]{1,2})?$/

export function parseEntryMark(raw: string): string | null | undefined {
  const value = raw.replace(',', '.').trim()
  if (value === '') return null
  return ENTRY_MARK.test(value) ? value : undefined
}

/** Messages for the errors private.guard_entry raises. */
export const ENTRY_ERRORS: Record<string, string> = {
  wrong_sex_for_event: 'That athlete cannot enter this event: it is for the other sex.',
  outside_age_group: 'That athlete is outside this event’s age group.',
  date_of_birth_required: 'Add a date of birth to that athlete before entering an age-group event.',
  relays_need_teams: 'Relays take teams, not single athletes.',
  teams_only_in_relays: 'Only relays take teams.',
  members_only_in_relays: 'Team members only run in relays.',
  already_in_another_team: 'One of those athletes already runs for another team in this relay.',
  mixed_two_each: 'A mixed relay runs two women and two men.',
  not_a_team: 'That entry is not a relay team.',
  too_many_members: 'A team has four athletes and at most two reserves.',
  not_registered: 'One of those athletes is no longer on EdgeTime, or did not register for this meet. Reload the page and choose again.',
  already_on_your_list: 'Someone with that name and date of birth is already on your athlete list. Search the name and tick them, unless they are already in this event.',
  already_on_edgetime: 'Someone with that name and date of birth is already on EdgeTime. Search the name and tick them.',
  athlete_other_organization: 'That athlete belongs to another organization.',
}

type AthleteField = 'firstName' | 'lastName' | 'sex' | 'dateOfBirth' | 'countryCode' | 'clubId'

export type AthleteInput = Record<AthleteField, string>

/** `birthDateNeeded` is off only when support corrects an athlete who was saved without one. */
export function validateAthlete(
  input: AthleteInput,
  today: string,
  birthDateNeeded = true,
): { ok: true; row: { first_name: string; last_name: string; sex: AthleteSex; date_of_birth: string | null; country_code: string | null; club_id: string | null } } | { ok: false; fieldErrors: Partial<Record<AthleteField, string>> } {
  const errors: Partial<Record<AthleteField, string>> = {}
  const first = tidy(input.firstName)
  const last = tidy(input.lastName)
  if (!first) errors.firstName = 'Enter the first name.'
  else if (first.length > NAME_MAX) errors.firstName = `Use at most ${NAME_MAX} characters.`
  if (!last) errors.lastName = 'Enter the last name.'
  else if (last.length > NAME_MAX) errors.lastName = `Use at most ${NAME_MAX} characters.`
  if (!isAthleteSex(input.sex)) errors.sex = 'Choose female or male.'
  const dob = input.dateOfBirth
  if (!dob && birthDateNeeded) {
    errors.dateOfBirth = 'Enter their date of birth.'
  } else if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(`${dob}T00:00:00Z`)))) {
    errors.dateOfBirth = 'Enter the date of birth as day, month and year.'
  } else if (dob && (dob < '1900-01-01' || dob > today)) {
    errors.dateOfBirth = 'Enter a date of birth in the past.'
  }
  if (input.countryCode && !/^[A-Z]{2}$/.test(input.countryCode)) errors.countryCode = 'Choose a country from the list.'
  if (input.clubId && !/^[0-9a-f-]{36}$/i.test(input.clubId)) errors.clubId = 'Choose a club from the list.'
  if (Object.keys(errors).length || !isAthleteSex(input.sex)) return { ok: false, fieldErrors: errors }
  return {
    ok: true,
    row: {
      first_name: first,
      last_name: last,
      sex: input.sex,
      date_of_birth: dob || null,
      country_code: input.countryCode || null,
      club_id: input.clubId || null,
    },
  }
}

export function validateClub(name: string, shortName: string) {
  const errors: Partial<Record<'name' | 'shortName', string>> = {}
  const n = tidy(name)
  const s = tidy(shortName).toLocaleUpperCase('en')
  const problem = n ? clubError(n) : 'Enter the club or school name.'
  if (problem) errors.name = problem
  if (s.length > CLUB_SHORT_MAX) errors.shortName = `Use at most ${CLUB_SHORT_MAX} characters.`
  return Object.keys(errors).length
    ? ({ ok: false, fieldErrors: errors } as const)
    : ({ ok: true, name: n, shortName: s || null } as const)
}
