import { describe, expect, it } from 'vitest'
import { overallRows, standingsAfter, type CombinedRow } from '@/lib/combined'
import { roundAdvances, roundOrder } from '@/lib/events'
import { buildBoard } from '@/lib/results-board'

const row = (entry: string, part: number, over: Partial<CombinedRow>): CombinedRow => ({
  entry_id: entry, bib: null, first_name: 'Ada', last_name: entry, sex: 'male', country_code: 'NG', club: null, part,
  status: 'ok', mark: 1, wind: null, points: 1, total: 0, overall: 'ok', official: false, ...over,
})

describe('the overall table of a decathlon', () => {
  const rows = [
    row('a', 1, { total: 1700 }), row('a', 2, { total: 1700 }),
    row('b', 1, { total: 1900 }), row('b', 2, { total: 1900 }),
    row('c', 1, { total: 1700 }), row('c', 2, { total: 1700 }),
    row('d', 1, { total: 2000, overall: 'dnf' }), row('d', 2, { total: 2000, overall: 'dnf', status: 'dns' }),
    row('e', 1, { overall: null, status: null }), row('e', 2, { overall: null, status: null }),
  ]
  it('ranks everyone once by total, ties sharing a place, whoever stopped last and without a total', () => {
    const [board] = buildBoard(overallRows(rows), 'points', null, null)
    expect(board!.state).toBe('provisional')
    expect(board!.athletes.map((a) => [a.entryId, a.place, a.mark])).toEqual([['b', 1, 1900], ['a', 2, 1700], ['c', 2, 1700], ['e', null, null], ['d', null, null]])
  })
  it('says who led after each event, and waits while somebody still has to go', () => {
    const at = (id: string, points: (number | null)[], over: Partial<CombinedRow> = {}) =>
      points.map((p, i) => row(id, i + 1, { points: p, status: p === null ? null : 'ok', ...over }))
    const after = standingsAfter([...at('a', [900, 700, 800]), ...at('b', [800, 900, null]), ...at('c', [800, 800, 600]), ...at('d', [950, null, null], { overall: 'dnf' })])
    const line = (id: string) => [1, 2, 3].map((p) => after.get(`${id}:${p}`) && Object.values(after.get(`${id}:${p}`)!))
    expect(line('a')).toEqual([[900, 2], [1600, 2], [2400, null]])
    expect(line('b')).toEqual([[800, 3], [1700, 1], undefined])
    expect(line('c')).toEqual([[800, 3], [1600, 2], [2200, null]])
    expect(line('d')).toEqual([[950, 1], undefined, undefined])
  })
  it('is official when the database says so', () => {
    expect(buildBoard(overallRows(rows.map((r) => ({ ...r, official: true }))), 'points', null, null)[0]!.state).toBe('official')
  })
  it('puts the events before the final, in their order, and sends nobody on', () => {
    expect(roundOrder('part', 2)).toBeLessThan(roundOrder('part', 10))
    expect(roundOrder('part', 10)).toBeLessThan(roundOrder('qualification'))
    expect(roundAdvances('part')).toBe(false)
  })
})
