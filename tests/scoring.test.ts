import { describe, expect, it } from 'vitest'
import { buildStandings, formatPoints, presetOf, scoreFinal, type ScoringRow } from '@/lib/scoring'

const EIGHT = [8, 7, 6, 5, 4, 3, 2, 1]
let n = 0
function row(p: Partial<ScoringRow> & { mark: number | null }): ScoringRow {
  n++
  return {
    round_id: 'r100w', event_name: '100m', sex: 'women', age_group: null, age_group_order: null, result_type: 'time', relay: false,
    entry_id: `e${n}`, athlete_id: `a${n}`, first_name: `A${n}`, last_name: 'Test', country_code: 'NG', club: null, team_name: null,
    status: 'ok', ...p,
  }
}

describe('scoreFinal', () => {
  it('gives the table by place and splits ties', () => {
    const rows = [row({ mark: 11000 }), row({ mark: 11200 }), row({ mark: 11200 }), row({ mark: 11500 }), row({ mark: null, status: 'dnf' })]
    const s = scoreFinal(rows, 'time', EIGHT)
    expect(s.map((x) => [x.place, x.points])).toEqual([[1, 8], [2, 6.5], [2, 6.5], [4, 5]])
  })

  it('higher is better for jumps; places past the table score nothing; empty table scores nothing', () => {
    const rows = [row({ mark: 600, result_type: 'distance' }), row({ mark: 650, result_type: 'distance' }), row({ mark: 500, result_type: 'distance' })]
    expect(scoreFinal(rows, 'distance', [5, 3]).map((x) => x.points)).toEqual([5, 3, 0])
    expect(scoreFinal(rows, 'distance', []).every((x) => x.points === 0)).toBe(true)
  })
})

describe('buildStandings', () => {
  it('adds team points by sex, overall and age group, ranks ties on wins, and keeps relays out of individual', () => {
    const rows = [
      row({ mark: 11000, club: 'Lagos', athlete_id: 'ada', age_group: 'U20', age_group_order: 2 }),
      row({ mark: 11100, club: 'Benin', age_group: 'U20', age_group_order: 2 }),
      row({ round_id: 'r200w', event_name: '200m', mark: 23000, club: 'Lagos', athlete_id: 'ada' }),
      row({ round_id: 'r100m', sex: 'men', mark: 10500, club: 'Benin', age_group: 'U18', age_group_order: 1 }),
      row({ round_id: 'rrel', sex: 'mixed', relay: true, athlete_id: null, mark: 42000, club: null, team_name: 'Mixed Stars' }),
      row({ round_id: 'rrel', sex: 'mixed', relay: true, athlete_id: null, mark: 43000, club: 'Benin', team_name: 'Benin A' }),
    ]
    const st = buildStandings(rows, EIGHT)
    expect(st.finals).toBe(4)
    const t = (k: string) => st.tables.find((x) => x.key === k)?.teams.map((x) => [x.rank, x.team, x.points])
    expect(t('overall')).toEqual([[1, 'Benin', 22], [2, 'Lagos', 16], [3, 'Mixed Stars', 8]])
    expect(t('women')).toEqual([[1, 'Lagos', 16], [2, 'Benin', 7]])
    expect(t('men')).toEqual([[1, 'Benin', 8]])
    expect(st.tables.map((x) => x.key)).toEqual(['overall', 'women', 'men', 'age:U18', 'age:U20'])
    expect(st.scorers.women[0]).toMatchObject({ rank: 1, athleteId: 'ada', name: expect.stringMatching(/^TEST, A/), points: 16, events: 2 })
    expect(st.scorers.women.some((s) => s.points === 8 && s.events === 1)).toBe(false)
  })

  it('breaks a points tie on wins and shares the rank when everything is equal', () => {
    const rows = [
      row({ round_id: 'x', mark: 11000, club: 'A' }), row({ round_id: 'x', mark: 11100, club: 'B' }), row({ round_id: 'x', mark: 11200, club: 'B' }),
      row({ round_id: 'y', mark: 11000, club: 'C' }), row({ round_id: 'y', mark: 11200, club: 'D' }),
    ]
    // [8, 2] table: A 8 (1 win), B 2, C 8 (1 win), D 2 → A and C tie on everything, B and D too.
    const teams = buildStandings(rows, [8, 2]).tables[0]!.teams
    expect(teams.map((x) => [x.rank, x.team])).toEqual([[1, 'A'], [1, 'C'], [3, 'B'], [3, 'D']])
  })
})

describe('helpers', () => {
  it('formats points and finds presets', () => {
    expect([formatPoints(6.5), formatPoints(7)]).toEqual(['6.5', '7'])
    expect(presetOf([10, 8, 6, 5, 4, 3, 2, 1])?.key).toBe('10')
    expect(presetOf([])?.key).toBe('none')
    expect(presetOf([9, 1])).toBeUndefined()
  })
})
