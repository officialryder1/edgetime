import { describe, expect, it } from 'vitest'
import { participantList, type ParticipantRow } from '@/lib/participants'

const row = (p: Partial<ParticipantRow>): ParticipantRow => ({
  entry_id: crypto.randomUUID(),
  competition_event_id: 'e100',
  athlete_id: null,
  first_name: null,
  last_name: null,
  club: null,
  country_code: 'NG',
  bib: null,
  team_name: null,
  runners: null,
  scratched: false,
  sex: null,
  ...p,
})
const rows = [
  row({ athlete_id: 'a', first_name: 'Ada', last_name: 'Okafor', club: 'Lagos Sprint Academy', bib: 101 }),
  row({ athlete_id: 'a', first_name: 'Ada', last_name: 'Okafor', club: 'Lagos Sprint Academy', competition_event_id: 'elj', scratched: true }),
  row({ athlete_id: 'b', first_name: 'Bísí', last_name: 'Adébáyọ̀', club: 'Edo Track Academy' }),
  row({ team_name: 'Edo Track Academy A', runners: 'Chi Eze, Dayo Bello, Efe Musa, Ife Ojo', competition_event_id: 'erelay' }),
]
const label = (id: string) => ({ e100: '100m', elj: 'Long jump', erelay: '4 × 100m relay' })[id] ?? id

describe('participantList', () => {
  it('lists each athlete once with all their events, and each team on its own', () => {
    const { athletes, teams } = participantList(rows, label)
    expect(athletes.map((a) => a.name)).toEqual(['Bísí ADÉBÁYỌ̀', 'Ada OKAFOR'])
    expect(athletes[1]!.events).toMatchObject([
      { event: '100m', scratched: false },
      { event: 'Long jump', scratched: true },
    ])
    expect(teams).toHaveLength(1)
  })

  it('finds athletes by name or club, ignoring accents and case', () => {
    expect(participantList(rows, label, 'adebayo').athletes.map((a) => a.id)).toEqual(['b'])
    expect(participantList(rows, label, 'lagos sprint').athletes.map((a) => a.id)).toEqual(['a'])
  })

  it('finds a relay team by a runner', () => {
    const { athletes, teams } = participantList(rows, label, 'dayo')
    expect(athletes).toHaveLength(0)
    expect(teams.map((t) => t.name)).toEqual(['Edo Track Academy A'])
  })
})
