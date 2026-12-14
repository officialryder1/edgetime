import { describe, expect, it } from 'vitest'
import { markValue, middleLanes, nextFreePosition, rank, seed, serpentine, suggestHeats } from '@/lib/seeding'

// A fixed sequence makes the draws repeatable; the rules under test do not depend on the luck.
function rngFrom(seedValue: number) {
  let x = seedValue
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648
    return x / 2147483648
  }
}

const sprinters = (marks: (string | null)[]) => marks.map((mark, i) => ({ entryId: `e${i + 1}`, mark }))

describe('marks', () => {
  it('reads times and distances as numbers', () => {
    expect(markValue('10.45')).toBe(10.45)
    expect(markValue('1:52.30')).toBeCloseTo(112.3)
    expect(markValue('2:10:05')).toBe(7805)
    expect(markValue(null)).toBeNull()
    expect(markValue('fast')).toBeNull()
  })
  it('ranks times low first and field marks high first, unmarked last', () => {
    const a = sprinters(['11.20', null, '10.90', '11.05'])
    expect(rank(a, 'time', rngFrom(1)).map((x) => x.entryId)).toEqual(['e3', 'e4', 'e1', 'e2'])
    const b = sprinters(['7.10', '7.82', null])
    expect(rank(b, 'distance', rngFrom(1)).map((x) => x.entryId)).toEqual(['e2', 'e1', 'e3'])
  })
})

describe('heats', () => {
  it('deal the ranking in a zigzag so heats are equally strong', () => {
    expect(serpentine([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 6, 7], [2, 5], [3, 4]])
  })
  it('are suggested from the lanes, or one group up to 20', () => {
    expect(suggestHeats(17, 8)).toBe(3)
    expect(suggestHeats(12, null)).toBe(1)
    expect(suggestHeats(40, null)).toBe(3)
  })
})

describe('lanes', () => {
  it('fill from the middle of the track', () => {
    expect(middleLanes(8, 4)).toEqual([3, 4, 5, 6])
    expect(middleLanes(8, 5)).toEqual([2, 3, 4, 5, 6])
    expect(middleLanes(9, 9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
  it('put the best four in 3–6, the next two in 7–8 and the last two in 1–2 when ranked', () => {
    const eight = sprinters(['10.1', '10.2', '10.3', '10.4', '10.5', '10.6', '10.7', '10.8'])
    for (let s = 1; s <= 20; s++) {
      const r = seed(eight, { heats: 1, lanes: 8, laneDraw: 'ranked', result: 'time' }, rngFrom(s))
      if (!r.ok) throw new Error(r.message)
      const lane = new Map(r.heats[0]!.map((p) => [p.entryId, p.position]))
      expect(['e1', 'e2', 'e3', 'e4'].map((e) => lane.get(e)).sort()).toEqual([3, 4, 5, 6])
      expect(['e5', 'e6'].map((e) => lane.get(e)).sort()).toEqual([7, 8])
      expect(['e7', 'e8'].map((e) => lane.get(e)).sort()).toEqual([1, 2])
    }
  })
  it('give every athlete one lane, all in range, in every heat', () => {
    const field = sprinters(Array.from({ length: 19 }, (_, i) => (i % 4 === 0 ? null : `1${i % 10}.${10 + i}`)))
    const r = seed(field, { heats: 3, lanes: 8, laneDraw: 'lot', result: 'time' }, rngFrom(7))
    if (!r.ok) throw new Error(r.message)
    expect(r.heats.map((h) => h.length)).toEqual([7, 6, 6])
    expect(new Set(r.heats.flat().map((p) => p.entryId)).size).toBe(19)
    for (const h of r.heats) {
      expect(new Set(h.map((p) => p.position)).size).toBe(h.length)
      expect(h.every((p) => p.position >= 1 && p.position <= 8)).toBe(true)
    }
  })
})

describe('orders and limits', () => {
  it('number non-lane races and field groups from 1', () => {
    const r = seed(sprinters(['7.1', '6.9', null]), { heats: 1, lanes: null, laneDraw: 'lot', result: 'distance' }, rngFrom(3))
    if (!r.ok) throw new Error(r.message)
    expect(r.heats[0]!.map((p) => p.position)).toEqual([1, 2, 3])
  })
  it('refuse too few lanes or more heats than athletes', () => {
    expect(seed(sprinters(Array(17).fill(null)), { heats: 2, lanes: 8, laneDraw: 'lot', result: 'time' })).toMatchObject({ ok: false, field: 'heats' })
    expect(seed(sprinters([null, null]), { heats: 3, lanes: null, laneDraw: 'lot', result: 'time' })).toMatchObject({ ok: false, field: 'heats' })
    expect(seed(sprinters([null]), { heats: 1, lanes: 13, laneDraw: 'lot', result: 'time' })).toMatchObject({ ok: false, field: 'lanes' })
  })
  it('put a late addition in the free lane nearest the middle, or last in the order', () => {
    expect(nextFreePosition([4, 5, 3], 8)).toBe(6)
    expect(nextFreePosition([1, 2, 3, 4, 5, 6, 7, 8], 8)).toBeNull()
    expect(nextFreePosition([1, 2, 5], null)).toBe(6)
  })
})
