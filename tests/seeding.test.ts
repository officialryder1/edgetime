import { describe, expect, it } from 'vitest'
import { circleHeats, circleOf, laneGroups, markValue, middleLanes, nextFreePosition, rank, seed, seedRanking, seedsByTime, serpentine, sharesLanes, suggestHeats, trackOf } from '@/lib/seeding'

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
  it('on a straight put the best four in 3–6, the next two in 2 and 7 and the last two in 1 and 8 when ranked', () => {
    const eight = sprinters(['10.1', '10.2', '10.3', '10.4', '10.5', '10.6', '10.7', '10.8'])
    for (let s = 1; s <= 20; s++) {
      const r = seed(eight, { heats: 1, lanes: 8, laneDraw: 'ranked', track: 'straight', result: 'time' }, rngFrom(s))
      if (!r.ok) throw new Error(r.message)
      const lane = new Map(r.heats[0]!.map((p) => [p.entryId, p.position]))
      expect(['e1', 'e2', 'e3', 'e4'].map((e) => lane.get(e)).sort()).toEqual([3, 4, 5, 6])
      expect(['e5', 'e6'].map((e) => lane.get(e)).sort()).toEqual([2, 7])
      expect(['e7', 'e8'].map((e) => lane.get(e)).sort()).toEqual([1, 8])
    }
  })
  it('give every athlete one lane, all in range, in every heat', () => {
    const field = sprinters(Array.from({ length: 19 }, (_, i) => (i % 4 === 0 ? null : `1${i % 10}.${10 + i}`)))
    const r = seed(field, { heats: 3, lanes: 8, laneDraw: 'lot', track: 'straight', result: 'time' }, rngFrom(7))
    if (!r.ok) throw new Error(r.message)
    expect(r.heats.map((h) => h.length).sort()).toEqual([6, 6, 7])
    expect(new Set(r.heats.flat().map((p) => p.entryId)).size).toBe(19)
    for (const h of r.heats) {
      expect(new Set(h.map((p) => p.position)).size).toBe(h.length)
      expect(h.every((p) => p.position >= 1 && p.position <= 8)).toBe(true)
    }
  })
})

describe('World Athletics lanes (Technical Rules 20.4.3 to 20.4.8)', () => {
  const event = (code: string, category: string, distance_m: number | null) => ({ code, category, distance_m, result_type: 'time', uses_lanes: true, sport: 'track_and_field' })
  it('has a table for each kind of race, on eight and nine lanes', () => {
    expect(laneGroups('bend', 8, 8)).toEqual([[5, 6, 7], [3, 4, 8], [1, 2]])
    expect(laneGroups('oval', 8, 8)).toEqual([[4, 5, 6, 7], [3, 8], [1, 2]])
    expect(laneGroups('straight', 9, 9)).toEqual([[4, 5, 6], [3, 7], [2, 8], [1, 9]])
    expect(laneGroups('bend', 9, 9)).toEqual([[5, 6, 7, 8], [3, 4, 9], [1, 2]])
    expect(laneGroups('oval', 9, 9)).toEqual([[5, 6, 7], [4, 8], [3, 9], [1, 2]])
  })
  it('leaves the inside lanes free', () => {
    expect(laneGroups('straight', 8, 7).flat()).not.toContain(1)
    expect(laneGroups('bend', 8, 4)).toEqual([[5, 6, 7], [8]])
    // Nine lanes and eight athletes: as eight lanes, with lane 2 as lane 1.
    expect(laneGroups('oval', 9, 8)).toEqual([[5, 6, 7, 8], [4, 9], [2, 3]])
  })
  it('uses every lane once on any track', () => {
    for (const track of ['straight', 'bend', 'oval', 'water'] as const)
      for (let lanes = 1; lanes <= 12; lanes++)
        for (let n = 1; n <= lanes; n++) {
          const used = laneGroups(track, lanes, n).flat()
          expect([new Set(used).size, used.every((l) => l >= 1 && l <= lanes)], `${track} ${lanes} ${n}`).toEqual([n, true])
        }
  })
  it('knows which table and which ranking a race takes', () => {
    expect([event('100m', 'sprint', 100), event('110mH', 'hurdles', 110), event('200m', 'sprint', 200), event('400mH', 'hurdles', 400), event('800m', 'middle_distance', 800), event('4x100m', 'relay', 400), event('ShuttleHR', 'relay', null)].map(trackOf)).toEqual(['straight', 'straight', 'bend', 'oval', 'oval', 'oval', 'straight'])
    expect([event('400m', 'sprint', 400), event('4x400m', 'relay', 1600), event('800m', 'middle_distance', 800)].map(seedsByTime)).toEqual([false, false, true])
  })
  it('puts the fastest in the middle on water, and seeds later rounds there by time', () => {
    const swim = { ...event('SwFree50', 'sprint', 50), sport: 'swimming' }
    expect([trackOf(swim), seedsByTime(swim)]).toEqual(['water', true])
    expect(laneGroups('water', 8, 8).flat()).toEqual([4, 5, 3, 6, 2, 7, 1, 8])
    expect(laneGroups('water', 6, 4).flat()).toEqual([3, 4, 2, 5])
  })
})

describe('heats by World Athletics', () => {
  const ids = (heats: { entryId: string }[][]) => heats.map((h) => h.map((p) => p.entryId).sort().join())
  it('draws the order of the heats by lot', () => {
    const field = sprinters(['10.1', '10.2', '10.3', '10.4'])
    const first = new Set(Array.from({ length: 20 }, (_, s) => {
      const r = seed(field, { heats: 2, lanes: 8, laneDraw: 'lot', track: 'straight', result: 'time' }, rngFrom(s * 7919 + 1))
      if (!r.ok) throw new Error(r.message)
      expect(ids(r.heats).sort()).toEqual(['e1,e4', 'e2,e3'])
      return ids(r.heats)[0]
    }))
    expect(first.size).toBe(2)
  })
  it('keeps clubmates apart without moving anyone to another row', () => {
    const team = ['x', 'y', 'y', 'x', null, null]
    const r = seedRanking(team.map((t, i) => ({ entryId: `e${i + 1}`, mark: null, team: t })), { heats: 2, lanes: 8, laneDraw: 'lot', track: 'straight' }, rngFrom(5))
    if (!r.ok) throw new Error(r.message)
    for (const h of ids(r.heats)) {
      expect(h.includes('e1') && h.includes('e4')).toBe(false)
      expect(h.includes('e2') && h.includes('e3')).toBe(false)
    }
  })
})

describe('orders and limits', () => {
  it('number non-lane races and field groups from 1', () => {
    const r = seed(sprinters(['7.1', '6.9', null]), { heats: 1, lanes: null, laneDraw: 'lot', track: 'straight', result: 'distance' }, rngFrom(3))
    if (!r.ok) throw new Error(r.message)
    expect(r.heats[0]!.map((p) => p.position)).toEqual([1, 2, 3])
  })
  it('refuse too few lanes or more heats than athletes', () => {
    expect(seed(sprinters(Array(17).fill(null)), { heats: 2, lanes: 8, laneDraw: 'lot', track: 'straight', result: 'time' })).toMatchObject({ ok: false, field: 'heats' })
    expect(seed(sprinters([null, null]), { heats: 3, lanes: null, laneDraw: 'lot', track: 'straight', result: 'time' })).toMatchObject({ ok: false, field: 'heats' })
    expect(seed(sprinters([null]), { heats: 1, lanes: 13, laneDraw: 'lot', track: 'straight', result: 'time' })).toMatchObject({ ok: false, field: 'lanes' })
  })
  it('put two in the outside lanes of an 800m with more athletes than lanes', () => {
    const plan = { heats: 1, lanes: 8, laneDraw: 'ranked', track: 'oval', result: 'time', perLane: 2 } as const
    const places = (n: number) => {
      const r = seed(sprinters(Array.from({ length: n }, (_, i) => `1:${50 + i}.00`)), plan, rngFrom(7))
      if (!r.ok) throw new Error(r.message)
      return r.heats[0]!
    }
    expect(places(10).map((p) => p.position)).toEqual([1, 2, 3, 4, 5, 6, 7.1, 7.2, 8.1, 8.2])
    expect(places(16)).toHaveLength(16)
    expect(places(8).every((p) => p.position % 1 === 0)).toBe(true)
    // The best are drawn into lanes 4 to 7, both halves of lane 7 included.
    expect(places(10).filter((p) => p.position >= 4 && p.position < 8).map((p) => p.entryId).sort()).toEqual(['e1', 'e2', 'e3', 'e4', 'e5'])
    expect(seed(sprinters(Array(17).fill(null)), plan)).toMatchObject({ ok: false, field: 'heats' })
    expect(nextFreePosition([1, 2], 2)).toBeNull()
    expect(nextFreePosition([1, 2], 2, true)).toBe(2.2)
    expect(nextFreePosition([1.2, 2.1, 2.2], 2, true)).toBe(1.1)
    expect(nextFreePosition([1.1, 1.2, 2.1, 2.2], 2, true)).toBeNull()
  })
  it('share lanes in the 800m only', () => {
    const def = { code: '800m', category: 'middle_distance', distance_m: 800, sport: 'track_and_field', uses_lanes: true }
    expect(sharesLanes(def)).toBe(true)
    expect(sharesLanes({ ...def, category: 'relay' })).toBe(false)
    expect(sharesLanes({ ...def, distance_m: 400 })).toBe(false)
    expect(sharesLanes({ ...def, uses_lanes: false })).toBe(false)
  })
  it('put a late addition in the free lane nearest the middle, or last in the order', () => {
    expect(nextFreePosition([4, 5, 3], 8)).toBe(6)
    expect(nextFreePosition([1, 2, 3, 4, 5, 6, 7, 8], 8)).toBeNull()
    expect(nextFreePosition([1, 2, 5], null)).toBe(6)
  })
})

describe('heats in swimming', () => {
  const field = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
  it('puts the fastest in the last heats', () => {
    expect(circleHeats(field(6), 1, 8, 3)).toEqual([[1, 2, 3, 4, 5, 6]])
    expect(circleHeats(field(6), 2, 8, 3)).toEqual([[2, 4, 6], [1, 3, 5]])
    expect(circleHeats(field(9), 3, 8, 3)).toEqual([[3, 6, 9], [2, 5, 8], [1, 4, 7]])
    expect(circleHeats(field(15), 5, 3, 3)).toEqual([[13, 14, 15], [10, 11, 12], [3, 6, 9], [2, 5, 8], [1, 4, 7]])
    expect(circleHeats(field(9), 3, 3, 2)).toEqual([[7, 8, 9], [2, 4, 6], [1, 3, 5]])
  })
  it('places everyone once, within the lanes, and at least three to a heat', () => {
    for (const circle of [2, 3])
      for (const lanes of [6, 8, 10])
        for (let n = 1; n <= 60; n++)
          for (let heats = Math.ceil(n / lanes); heats <= Math.min(n, Math.ceil(n / lanes) + 2); heats++) {
            const out = circleHeats(field(n), heats, lanes, circle)
            const sizes = out.map((h) => h.length)
            expect(out.flat().sort((a, b) => a - b), `${n} in ${heats}x${lanes}`).toEqual(field(n))
            expect([Math.max(...sizes) <= lanes, Math.min(...sizes) >= Math.min(3, Math.floor(n / heats))], `${n} in ${heats}x${lanes}`).toEqual([true, true])
          }
  })
  it('knows which races it is for', () => {
    const swim = (category: string, distance_m: number, uses_lanes = true, sport = 'swimming') => circleOf({ code: 'x', category, distance_m, uses_lanes, sport })
    expect([swim('sprint', 50), swim('sprint', 200), swim('sprint', 400), swim('sprint', 1500), swim('relay', 800)]).toEqual([3, 3, 2, 2, 3])
    expect([swim('sprint', 5000, false), swim('sprint', 100, true, 'track_and_field'), swim('sprint', 500, true, 'canoeing')]).toEqual([undefined, undefined, undefined])
  })
  it('keeps that order when a round is seeded', () => {
    const r = seed(['30.0', '27.0', '29.0', '28.0', '31.0', '32.0'].map((mark, i) => ({ entryId: `s${i}`, mark })), { heats: 2, lanes: 8, laneDraw: 'ranked', track: 'water', result: 'time', circle: 3 })
    expect(r.ok && r.heats.map((h) => h.map((p) => `${p.position}:${p.entryId}`))).toEqual([['3:s5', '4:s3', '5:s0'], ['3:s4', '4:s1', '5:s2']])
  })
})
