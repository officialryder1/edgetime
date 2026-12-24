import { describe, expect, it } from 'vitest'
import { buildStandings, placeFinal, type ScoringRow } from '@/lib/scoring'

let n = 0
function row(p: Partial<ScoringRow> & { mark: number | null }): ScoringRow {
  n++
  return {
    round_id: 'r100w', event_name: '100m', sex: 'women', age_group: null, age_group_order: null, result_type: 'time', relay: false,
    entry_id: `e${n}`, athlete_id: `a${n}`, first_name: `A${n}`, last_name: 'Test', country_code: 'NG', club: null, team_name: null,
    status: 'ok', ...p,
  }
}

describe('placeFinal', () => {
  it('places by mark, shares tied places and leaves out invalid marks', () => {
    const rows = [row({ mark: 11000 }), row({ mark: 11200 }), row({ mark: 11200 }), row({ mark: 11500 }), row({ mark: null, status: 'dnf' })]
    expect(placeFinal(rows, 'time').map((x) => x.place)).toEqual([1, 2, 2, 4])
  })

  it('higher is better for jumps', () => {
    const rows = [row({ mark: 600, result_type: 'distance' }), row({ mark: 650, result_type: 'distance' }), row({ mark: 500, result_type: 'distance' })]
    const place = new Map(placeFinal(rows, 'distance').map((x) => [x.entryId, x.place]))
    expect(rows.map((r) => place.get(r.entry_id))).toEqual([2, 1, 3])
  })
})

describe('buildStandings', () => {
  it('counts medals by sex, overall and age group, and keeps relays out of the athletes list', () => {
    const rows = [
      row({ mark: 11000, club: 'Lagos', athlete_id: 'ada', age_group: 'U20', age_group_order: 2 }),
      row({ mark: 11100, club: 'Benin', age_group: 'U20', age_group_order: 2 }),
      row({ mark: 11300, club: 'Benin', age_group: 'U20', age_group_order: 2 }),
      row({ mark: 11400, club: 'Benin', age_group: 'U20', age_group_order: 2 }),
      row({ round_id: 'r200w', event_name: '200m', mark: 23000, club: 'Lagos', athlete_id: 'ada' }),
      row({ round_id: 'r100m', sex: 'men', mark: 10500, club: 'Benin', age_group: 'U18', age_group_order: 1 }),
      row({ round_id: 'rrel', sex: 'mixed', relay: true, athlete_id: null, mark: 42000, club: null, team_name: 'Mixed Stars' }),
      row({ round_id: 'rrel', sex: 'mixed', relay: true, athlete_id: null, mark: 43000, club: 'Benin', team_name: 'Benin A' }),
    ]
    const st = buildStandings(rows)
    expect(st.finals).toBe(4)
    const t = (k: string) => st.tables.find((x) => x.key === k)?.teams.map((x) => [x.rank, x.team, ...x.medals, x.total])
    // Lagos 2 golds beat Benin 1 gold however many silvers and bronzes Benin has; 4th place wins nothing.
    expect(t('overall')).toEqual([[1, 'Lagos', 2, 0, 0, 2], [2, 'Benin', 1, 2, 1, 4], [3, 'Mixed Stars', 1, 0, 0, 1]])
    expect(t('women')).toEqual([[1, 'Lagos', 2, 0, 0, 2], [2, 'Benin', 0, 1, 1, 2]])
    expect(t('men')).toEqual([[1, 'Benin', 1, 0, 0, 1]])
    expect(st.tables.map((x) => x.key)).toEqual(['overall', 'women', 'men', 'age:U18', 'age:U20'])
    expect(st.medallists.women[0]).toMatchObject({ rank: 1, athleteId: 'ada', name: expect.stringMatching(/^A\d* TEST$/), medals: [2, 0, 0], total: 2 })
    expect(st.medallists.women).toHaveLength(3)
  })

  it('gives both athletes the medal on a tie and shares the rank when the medals are equal', () => {
    const rows = [
      row({ round_id: 'x', mark: 11000, club: 'A' }), row({ round_id: 'x', mark: 11000, club: 'B' }), row({ round_id: 'x', mark: 11200, club: 'C' }),
      row({ round_id: 'y', mark: 11000, club: 'D' }), row({ round_id: 'y', mark: 11100, club: 'C' }),
    ]
    // x: A and B tie for gold, C is 3rd (bronze, no silver). y: D gold, C silver.
    const teams = buildStandings(rows).tables[0]!.teams
    expect(teams.map((x) => [x.rank, x.team, ...x.medals])).toEqual([[1, 'A', 1, 0, 0], [1, 'B', 1, 0, 0], [1, 'D', 1, 0, 0], [4, 'C', 0, 1, 1]])
  })
})
