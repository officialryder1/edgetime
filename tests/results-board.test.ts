import { describe, expect, it } from 'vitest'
import { buildBoard, eventSummary, roundState, roundSummary, type BoardRow } from '@/lib/results-board'
import type { ResultStatus } from '@/lib/results'

const row = (heat: number, entry: string, position: number, status: ResultStatus | null = null, mark: number | null = null, extra: Partial<BoardRow> = {}): BoardRow => ({
  heat_id: `h${heat}`,
  heat_number: heat,
  lanes: 8,
  heat_wind: null,
  official: false,
  corrected: false,
  official_at: null,
  entry_id: entry,
  position,
  bib: null,
  first_name: entry,
  last_name: entry,
  club: null,
  country_code: null,
  scratched: false,
  status,
  mark,
  wind: null,
  ...extra,
})

describe('results board', () => {
  it('names relay teams by team, with their runners on the second line', () => {
    const [heat] = buildBoard(
      [
        row(1, 't1', 4, null, null, { first_name: null, last_name: null, team_name: 'Kings College A', runners: 'Ada Okon, Bisi Bello' }),
        row(1, 't2', 5, null, null, { first_name: null, last_name: null, team_name: 'Kings College B', runners: null }),
        row(1, 'a', 6, null, null, { first_name: 'Ada', last_name: 'Okon', club: 'Edo' }),
      ],
      'time', null, null,
    )
    expect(heat!.athletes.map((a) => [a.name, a.club])).toEqual([
      ['Kings College A', 'Ada Okon, Bisi Bello'],
      ['Kings College B', 'Runners to be confirmed'],
      ['Ada OKON', 'Edo'],
    ])
  })

  it('shows a start list in lane order until results arrive', () => {
    const [heat] = buildBoard([row(1, 'b', 5), row(1, 'a', 3)], 'time', 1, null)
    expect(heat!.state).toBe('start-list')
    expect(heat!.athletes.map((a) => a.entryId)).toEqual(['a', 'b'])
  })

  it('puts results in finishing order, athletes still to come next, then statuses', () => {
    const [heat] = buildBoard(
      [row(1, 'dns', 1, 'dns'), row(1, 'slow', 2, 'ok', 11500), row(1, 'wait', 3), row(1, 'fast', 4, 'ok', 11200), row(1, 'dnf', 5, 'dnf')],
      'time',
      null,
      null,
    )
    expect(heat!.state).toBe('provisional')
    expect(heat!.athletes.map((a) => a.entryId)).toEqual(['fast', 'slow', 'wait', 'dnf', 'dns'])
    expect(heat!.athletes.map((a) => a.place)).toEqual([1, 2, null, null, null])
  })

  it('names each heat state', () => {
    const state = (extra: Partial<BoardRow>, status: ResultStatus | null = 'ok') =>
      buildBoard([row(1, 'a', 1, status, status === 'ok' ? 10000 : null, extra)], 'time', null, null)[0]!.state
    expect(state({}, null)).toBe('start-list')
    expect(state({})).toBe('provisional')
    expect(state({ corrected: true })).toBe('review')
    expect(state({ official: true })).toBe('official')
    expect(state({ official: true, corrected: true })).toBe('corrected')
  })

  it('shows Q at once but q only when every heat is complete', () => {
    const rows = [row(1, 'a', 1, 'ok', 11000), row(1, 'b', 2, 'ok', 11100), row(2, 'c', 1, 'ok', 11050), row(2, 'd', 2)]
    const marks = (r: BoardRow[]) => Object.fromEntries(buildBoard(r, 'time', 1, 1).flatMap((h) => h.athletes.map((a) => [a.entryId, a.qualifier])))
    expect(marks(rows)).toEqual({ a: 'Q', b: null, c: 'Q', d: null })
    rows[3] = row(2, 'd', 2, 'ok', 11300)
    expect(marks(rows)).toEqual({ a: 'Q', b: 'q', c: 'Q', d: null })
  })

  it('orders heats by number and keeps heat details', () => {
    const board = buildBoard([row(2, 'b', 1), row(1, 'a', 1, 'ok', 9990, { heat_wind: 1.2, official: true, official_at: '2027-03-06T09:40:00Z' })], 'time', null, null)
    expect(board.map((h) => h.number)).toEqual([1, 2])
    expect(board[0]).toMatchObject({ wind: 1.2, state: 'official', officialAt: '2027-03-06T09:40:00Z' })
  })
})

describe('round state', () => {
  it('follows the heats', () => {
    expect(roundState(undefined)).toBe('none')
    expect(roundState({ heats: 0, started: 0, official: 0 })).toBe('none')
    expect(roundState({ heats: 2, started: 0, official: 0 })).toBe('start-list')
    expect(roundState({ heats: 2, started: 1, official: 0 })).toBe('live')
    expect(roundState({ heats: 2, started: 2, official: 2 })).toBe('official')
  })
})

describe('round summary', () => {
  it('ranks everyone across heats by mark, keeps the Q and q from each heat, and puts non-finishers last', () => {
    const heats = buildBoard(
      [
        row(1, 'a', 4, 'ok', 11480), row(1, 'b', 5, 'ok', 11620), row(1, 'c', 6, 'dnf'),
        row(2, 'd', 4, 'ok', 11410), row(2, 'e', 5, 'ok', 11480), row(2, 'f', 6, 'ok', 11900), row(2, 'g', 3),
      ],
      'time', 1, 1,
    )
    expect(roundSummary(heats, 'time').map((x) => [x.entryId, x.rank, x.heat, x.qualifier])).toEqual([
      ['d', 1, 2, 'Q'],
      ['a', 2, 1, 'Q'],
      ['e', 2, 2, null], // ties share a rank; q waits until every heat is in (g has no result)
      ['b', 4, 1, null],
      ['f', 5, 2, null],
      ['c', null, 1, null],
    ])
  })
})

describe('event summary', () => {
  it('ranks the final first, then who went out before it, each athlete once, and who has no mark last', () => {
    const heats = buildBoard(
      [
        row(1, 'a', 4, 'ok', 11480), row(1, 'b', 5, 'ok', 11620), row(1, 'c', 6, 'dnf'),
        row(2, 'd', 4, 'ok', 11410), row(2, 'e', 5, 'ok', 11620), row(2, 'f', 6, 'ok', 11900), row(2, 'g', 3, 'ok', 11300),
      ],
      'time', 1, 1,
    )
    // g was fastest in the heats but did not finish the final; a's 11.70 there still beats b's 11.62 in the heats.
    const final = buildBoard([row(1, 'd', 4, 'ok', 11500), row(1, 'a', 5, 'ok', 11700), row(1, 'g', 6, 'dnf')], 'time', null, null)
    const summary = eventSummary([{ heats, nameOf: (n) => `Heat ${n}` }, { heats: final, nameOf: () => 'Final' }], 'time')
    expect(summary.map((x) => [x.entryId, x.rank, x.from, x.mark])).toEqual([
      ['d', 1, 'Final', 11500],
      ['a', 2, 'Final', 11700],
      ['b', 3, 'Heat 1', 11620],
      ['e', 3, 'Heat 2', 11620],
      ['f', 5, 'Heat 2', 11900],
      ['g', null, 'Final', summary.find((x) => x.entryId === 'g')!.mark],
      ['c', null, 'Heat 1', summary.find((x) => x.entryId === 'c')!.mark],
    ])
    // Before the final has results, the heats decide.
    expect(eventSummary([{ heats, nameOf: (n) => `Heat ${n}` }, { heats: [], nameOf: () => 'Final' }], 'time').map((x) => x.entryId)[0]).toBe('g')
  })
})
