import { describe, expect, it } from 'vitest'
import { entrant } from '@/lib/entrants'

const person = (first_name: string, last_name: string) => ({ first_name, last_name })

describe('entrant', () => {
  it('names an athlete with their club', () => {
    expect(entrant({ athlete_id: 'a1', team_name: null, athletes: { ...person('Ada', 'Okon'), sex: 'female', country_code: 'NG', clubs: { name: 'Edo Track' } } }))
      .toMatchObject({ name: 'OKON, Ada', detail: 'Edo Track', countryCode: 'NG', sex: 'female', athleteId: 'a1' })
  })

  it('names a team with its four runners in leg order, leaving out reserves', () => {
    const t = entrant({
      athlete_id: null,
      team_name: 'Kings College A',
      athletes: null,
      relay_members: [
        { leg: 2, athletes: person('Bisi', 'Bello') },
        { leg: 5, athletes: person('Efe', 'Eze') },
        { leg: 1, athletes: person('Ada', 'Okon') },
      ],
    })
    expect(t).toMatchObject({ name: 'Kings College A', detail: 'Ada Okon, Bisi Bello', sex: null, athleteId: null, lastName: 'Kings College A' })
  })

  it('says when a team has no runners yet, and skips rows it cannot name', () => {
    expect(entrant({ athlete_id: null, team_name: 'B', athletes: null, relay_members: [] })?.detail).toBe('Runners not picked yet')
    expect(entrant({ athlete_id: 'x', team_name: null, athletes: null })).toBeNull()
  })
})
