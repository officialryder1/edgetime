import { describe, expect, it } from 'vitest'
import { overallRows, type CombinedRow } from '@/lib/combined'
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
  it('is official when the database says so', () => {
    expect(buildBoard(overallRows(rows.map((r) => ({ ...r, official: true }))), 'points', null, null)[0]!.state).toBe('official')
  })
  it('puts the events before the final, in their order, and sends nobody on', () => {
    expect(roundOrder('part', 2)).toBeLessThan(roundOrder('part', 10))
    expect(roundOrder('part', 10)).toBeLessThan(roundOrder('qualification'))
    expect(roundAdvances('part')).toBe(false)
  })
})
