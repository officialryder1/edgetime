import { describe, expect, it } from 'vitest'
import { buildStandings, medalsByDay, placeFinal, readPoints, teamNumbers, type ScoringRow } from '@/lib/scoring'

const DEFAULT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1]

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
    const st = buildStandings(rows, DEFAULT_POINTS)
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
    const teams = buildStandings(rows, DEFAULT_POINTS).tables[0]!.teams
    expect(teams.map((x) => [x.rank, x.team, ...x.medals])).toEqual([[1, 'A', 1, 0, 0], [1, 'B', 1, 0, 0], [1, 'D', 1, 0, 0], [4, 'C', 0, 1, 1]])
  })
})

describe('athlete points', () => {
  it('adds up the points of every final, shares them on a tie and leaves out relays and places without points', () => {
    const rows = [
      row({ mark: 11000, athlete_id: 'ada', first_name: 'Ada' }), row({ mark: 11100, athlete_id: 'bisi', first_name: 'Bisi' }), row({ mark: 11100, athlete_id: 'chi', first_name: 'Chi' }), row({ mark: 11900, athlete_id: 'last' }),
      row({ round_id: 'r200w', event_name: '200m', mark: 24000, athlete_id: 'ada', first_name: 'Ada' }), row({ round_id: 'r200w', event_name: '200m', mark: 23000, athlete_id: 'bisi', first_name: 'Bisi' }),
      row({ round_id: 'r200w', event_name: '200m', mark: null, status: 'dq', athlete_id: 'chi' }),
      row({ round_id: 'rrel', relay: true, athlete_id: null, mark: 42000, team_name: 'Stars' }),
    ]
    const { women, men } = buildStandings(rows, [5, 3, 1]).points
    // Tie for 2nd covers 2nd and 3rd: (3 + 1) / 2 = 2 each. Ada 5 + 3, Bisi 2 + 5, Chi 2, and 4th place gets nothing.
    expect(women.map((p) => [p.rank, p.athleteId, p.points])).toEqual([[1, 'ada', 8], [2, 'bisi', 7], [3, 'chi', 2]])
    expect(women[0]!.events).toEqual([{ name: '100m', points: 5 }, { name: '200m', points: 3 }])
    expect(men).toEqual([])
  })

  it('shares the rank on equal totals', () => {
    const rows = [row({ round_id: 'x', mark: 11000 }), row({ round_id: 'y', mark: 11000 }), row({ round_id: 'y', mark: 11500 })]
    expect(buildStandings(rows, DEFAULT_POINTS).points.women.map((p) => p.rank)).toEqual([1, 1, 3])
  })
})

describe('readPoints', () => {
  it('reads the boxes and ignores empty ones at the end', () => {
    expect(readPoints(['10', ' 8 ', '6', '', ''])).toEqual({ ok: true, points: [10, 8, 6] })
  })
  it.each([[['', '']], [['5', '', '1']], [['0']], [['5', 'x']], [['5.5']], [['100']], [['3', '5']]])('refuses %j', (boxes) => {
    expect(readPoints(boxes).ok).toBe(false)
  })
})

describe('medals by day and team numbers', () => {
  const rows = [
    row({ entry_id: 'x1', mark: 11000, club: 'Lagos', athlete_id: 'ada' }),
    row({ entry_id: 'x2', mark: 11100, club: 'Benin' }),
    row({ entry_id: 'x3', mark: 11200, club: 'Benin' }),
    row({ entry_id: 'x4', mark: 11300, club: 'Benin' }),
    row({ entry_id: 'y1', round_id: 'rrel', relay: true, athlete_id: null, mark: 42000, club: 'Lagos', team_name: 'Lagos A' }),
    row({ entry_id: 'z1', round_id: 'later', mark: 23000, club: 'Lagos', athlete_id: 'ada' }),
  ]

  it('puts each final on its day, finals without a time last, and only the first three win', () => {
    const days = medalsByDay(rows, (id) => ({ r100w: 2, rrel: 1 })[id] ?? null)
    expect(days.map((d) => d.day)).toEqual([1, 2, null])
    expect(days[1]!.finals[0]!.medals.map((m) => m.entry_id)).toEqual(['x1', 'x2', 'x3'])
    expect(days[1]!.teams.map((t) => [t.team, ...t.medals])).toEqual([['Lagos', 1, 0, 0], ['Benin', 0, 1, 1]])
  })

  it('counts a team’s events once and each medallist once, relay runners included', () => {
    const entry = (entryId: string, eventId: string, team: string | null, ...athleteIds: string[]) => ({ entryId, eventId, team, athleteIds })
    const list = teamNumbers(
      [entry('x1', '100', 'Lagos', 'ada'), entry('z1', '200', 'Lagos', 'ada'), entry('y1', '4x1', 'Lagos', 'ada', 'b', 'c', 'd'), entry('x2', '100', 'Benin', 'e'), entry('x4', '100', 'Benin', 'f'), entry('q', '100', null, 'g')],
      rows,
    )
    expect(list).toEqual([
      { team: 'Lagos', events: 3, athletes: 4, medallists: 4 },
      { team: 'Benin', events: 1, athletes: 2, medallists: 1 },
    ])
  })
})
