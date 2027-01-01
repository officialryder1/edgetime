// Who an entry is: one athlete, or a relay team with its four runners. Start lists, results and timing files use it.
import { listName, type AthleteSex } from '@/lib/athletes'

type Person = { first_name: string; last_name: string }

export type EntrantRow = {
  athlete_id: string | null
  team_name: string | null
  athletes: (Person & { sex?: AthleteSex; country_code?: string | null; clubs: { name: string } | null }) | null
  relay_members?: { leg: number; athletes: Person | null }[]
}

export type Entrant = {
  /** "Ada OKON" or the team name. */
  name: string
  /** The club, or the team's runners in running order. */
  detail: string | null
  countryCode: string | null
  /** For the colour of the name; null for a team. */
  sex: AthleteSex | null
  /** Null for a team: teams have no bib. */
  athleteId: string | null
  firstName: string
  lastName: string
}

export function entrant(e: EntrantRow): Entrant | null {
  if (e.team_name) {
    const runners = (e.relay_members ?? [])
      .filter((m) => m.leg <= 4 && m.athletes)
      .sort((a, b) => a.leg - b.leg)
      .map((m) => listName(m.athletes!.first_name, m.athletes!.last_name))
    return {
      name: e.team_name,
      detail: runners.length ? runners.join(', ') : 'Athletes not picked yet',
      countryCode: null,
      sex: null,
      athleteId: null,
      firstName: '',
      lastName: e.team_name,
    }
  }
  if (!e.athletes || !e.athlete_id) return null
  return {
    name: listName(e.athletes.first_name, e.athletes.last_name),
    detail: e.athletes.clubs?.name ?? null,
    countryCode: e.athletes.country_code ?? null,
    sex: e.athletes.sex ?? null,
    athleteId: e.athlete_id,
    firstName: e.athletes.first_name,
    lastName: e.athletes.last_name,
  }
}
