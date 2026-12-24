import { listName, type AthleteSex } from '@/lib/athletes'

export type ParticipantRow = {
  entry_id: string
  competition_event_id: string
  athlete_id: string | null
  first_name: string | null
  last_name: string | null
  club: string | null
  country_code: string | null
  bib: number | null
  team_name: string | null
  runners: string | null
  scratched: boolean
  sex: AthleteSex | null
}

export type Entered = { eventId: string; event: string; scratched: boolean }
export type Athlete = { id: string; name: string; sortName: string; club: string | null; countryCode: string | null; sex: AthleteSex | null; bib: number | null; events: Entered[] }
export type Team = { id: string; name: string; runners: string | null; eventId: string; event: string; scratched: boolean }

/** Folds accents and case so "adebayo" finds "Adébáyọ̀". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Everyone entered, one line per athlete with all their events, and one per relay team. With a search, only athletes
 * whose name or club matches, and teams whose name or runners match.
 */
export function participantList(rows: ParticipantRow[], eventLabel: (eventId: string) => string, query = '') {
  const athletes = new Map<string, Athlete>()
  const teams: Team[] = []
  for (const r of rows) {
    const entered = { eventId: r.competition_event_id, event: eventLabel(r.competition_event_id), scratched: r.scratched }
    if (r.team_name) {
      teams.push({ id: r.entry_id, name: r.team_name, runners: r.runners, ...entered })
    } else if (r.athlete_id) {
      const a = athletes.get(r.athlete_id) ?? {
        id: r.athlete_id,
        name: listName(r.first_name ?? '', r.last_name ?? ''),
        sortName: `${r.last_name} ${r.first_name}`,
        club: r.club,
        countryCode: r.country_code,
        sex: r.sex,
        bib: r.bib,
        events: [],
      }
      a.events.push(entered)
      athletes.set(r.athlete_id, a)
    }
  }
  const words = fold(query).split(/\s+/).filter(Boolean)
  const matches = (...fields: (string | null)[]) => {
    const text = fold(fields.filter(Boolean).join(' '))
    return words.every((w) => text.includes(w))
  }
  return {
    athletes: [...athletes.values()].filter((a) => matches(a.name, a.club)).sort((a, b) => a.sortName.localeCompare(b.sortName)),
    teams: teams.filter((t) => matches(t.name, t.runners)).sort((a, b) => a.name.localeCompare(b.name) || a.event.localeCompare(b.event)),
  }
}
