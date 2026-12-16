import { describe, expect, it } from 'vitest'
import { buildBoard, type BoardRow } from '@/lib/results-board'
import { bestLabel } from '@/lib/results'

describe('bestLabel', () => {
  it('marks a PB when a time beats every earlier one, and an SB when it beats only this year', () => {
    expect(bestLabel(11340, { pb: 11410, sb: 11410 }, 'time')).toBe('PB')
    expect(bestLabel(11450, { pb: 11400, sb: 11500 }, 'time')).toBe('SB')
    expect(bestLabel(11450, { pb: 11400, sb: 11420 }, 'time')).toBeNull()
  })

  it('counts higher as better for distances and points', () => {
    expect(bestLabel(612, { pb: 600, sb: 590 }, 'distance')).toBe('PB')
    expect(bestLabel(595, { pb: 600, sb: 590 }, 'distance')).toBe('SB')
  })

  it('the first mark of a year after earlier ones is an SB; a first-ever mark, a tie or an aided mark is nothing', () => {
    expect(bestLabel(11500, { pb: 11400, sb: null }, 'time')).toBe('SB')
    expect(bestLabel(11500, undefined, 'time')).toBeNull()
    expect(bestLabel(11400, { pb: 11400, sb: 11400 }, 'time')).toBeNull()
    expect(bestLabel(11300, { pb: 11400, sb: 11400 }, 'time', true)).toBeNull()
  })
})

const row = (entry: string, mark: number | null, heatWind: number | null): BoardRow => ({
  heat_id: 'h1', heat_number: 1, lanes: 8, heat_wind: heatWind, official: false, corrected: false, official_at: null,
  entry_id: entry, position: 1, bib: null, first_name: entry, last_name: entry, club: null, country_code: null,
  scratched: false, status: mark === null ? null : 'ok', mark, wind: null,
})

describe('board bests', () => {
  it('carries PB and SB to the start list, and labels new bests unless the heat wind was too strong', () => {
    const of = new Map([['a', { pb: 11410, sb: 11410 }]])
    const [still] = buildBoard([row('a', null, null)], 'time', null, null, { of, wind: 'heat' })
    expect([still!.athletes[0]!.pb, still!.athletes[0]!.sb, still!.athletes[0]!.best]).toEqual([11410, 11410, null])
    expect(buildBoard([row('a', 11340, 1.8)], 'time', null, null, { of, wind: 'heat' })[0]!.athletes[0]!.best).toBe('PB')
    expect(buildBoard([row('a', 11340, 2.1)], 'time', null, null, { of, wind: 'heat' })[0]!.athletes[0]!.best).toBeNull()
  })
})
