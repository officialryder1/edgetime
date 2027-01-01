import { describe, expect, it } from 'vitest'
import { finishingOrder, formatMark, formatWind, parseMark, parseWind, feetInches, parseReaction, placeResults, qualify, quickMark, type Result } from '@/lib/results'
import { seedRanking } from '@/lib/seeding'

const ok = (entryId: string, mark: number): Result => ({ entryId, status: 'ok', mark })

describe('marks', () => {
  it('reads times in seconds, minutes and hours', () => {
    expect(parseMark('10.85', 'time')).toEqual({ ok: true, value: 10850 })
    expect(parseMark('10.851', 'time')).toEqual({ ok: true, value: 10851 })
    expect(parseMark('1:52.34', 'time')).toEqual({ ok: true, value: 112340 })
    expect(parseMark('2:10:05', 'time')).toEqual({ ok: true, value: 7805000 })
    expect(parseMark('10,5', 'time')).toEqual({ ok: true, value: 10500 })
    expect(parseMark('1:75.00', 'time').ok).toBe(false)
    expect(parseMark('fast', 'time').ok).toBe(false)
    expect(parseMark('0', 'time').ok).toBe(false)
  })
  it('reads distances and heights in metres, and points', () => {
    expect(parseMark('7.45', 'distance')).toEqual({ ok: true, value: 745 })
    expect(parseMark('2.1', 'height')).toEqual({ ok: true, value: 210 })
    expect(parseMark('9.50', 'height').ok).toBe(false)
    expect(parseMark('7032', 'points')).toEqual({ ok: true, value: 7032 })
    expect(parseMark('7.45.1', 'distance').ok).toBe(false)
  })
  it('shows times rounded up to the hundredth, and keeps every digit for editing', () => {
    expect(formatMark(10851, 'time')).toBe('10.86')
    expect(formatMark(10850, 'time')).toBe('10.85')
    expect(formatMark(112340, 'time')).toBe('1:52.34')
    expect(formatMark(7805000, 'time')).toBe('2:10:05.00')
    expect(formatMark(7805001, 'time', { road: true })).toBe('2:10:06')
    expect(formatMark(10851, 'time', { exact: true })).toBe('10.851')
    expect(formatMark(10850, 'time', { exact: true })).toBe('10.85')
    expect(formatMark(745, 'distance')).toBe('7.45')
    for (const v of [10851, 10850, 112340, 7805000, 60000]) {
      expect(parseMark(formatMark(v, 'time', { exact: true }), 'time')).toEqual({ ok: true, value: v })
    }
  })
  it('reads and shows wind', () => {
    expect(parseWind('+1.2')).toEqual({ ok: true, value: 1.2 })
    expect(parseWind('-0.4')).toEqual({ ok: true, value: -0.4 })
    expect(parseWind('')).toEqual({ ok: true, value: null })
    expect(parseWind('12').ok).toBe(false)
    expect(formatWind(0)).toBe('+0.0')
    expect(formatWind(-0.4)).toBe('−0.4')
  })
})

describe('places', () => {
  it('ranks times low to high and marks high to low, with ties sharing a place', () => {
    const times = placeResults([ok('a', 11000), ok('b', 10900), ok('c', 11000), ok('d', 11200), { entryId: 'e', status: 'dnf', mark: null }], 'time')
    expect(Object.fromEntries(times)).toEqual({ b: 1, a: 2, c: 2, d: 4 })
    const jumps = placeResults([ok('a', 700), ok('b', 745)], 'distance')
    expect(Object.fromEntries(jumps)).toEqual({ b: 1, a: 2 })
  })
  it('lists placed athletes before NM, DNF, DQ and DNS', () => {
    const order = finishingOrder(
      [{ entryId: 'dns', status: 'dns', mark: null }, ok('slow', 12000), { entryId: 'dq', status: 'dq', mark: null }, ok('fast', 11000)],
      'time',
    )
    expect(order.map((r) => r.entryId)).toEqual(['fast', 'slow', 'dq', 'dns'])
  })
})

describe('qualifying', () => {
  const heats = [
    [ok('a1', 10900), ok('a2', 11000), ok('a3', 11050), ok('a4', 11400)],
    [ok('b1', 10950), ok('b2', 11100), ok('b3', 11020), ok('b4', 11030)],
  ]
  it('takes the first places of each heat, then the best marks of the rest', () => {
    const q = qualify(heats, 'time', 2, 2)
    expect(Object.fromEntries(q.marks)).toEqual({ a1: 'Q', b1: 'Q', a2: 'Q', b3: 'Q', b4: 'q', a3: 'q' })
    expect(q.ranking).toEqual(['a1', 'b1', 'a2', 'b3', 'b4', 'a3'])
  })
  it('lets an athlete tied with the last qualifier through', () => {
    const tied = [[ok('a', 10000), ok('b', 11000)], [ok('c', 10500), ok('d', 11000)]]
    expect(qualify(tied, 'time', 1, 1).ranking).toEqual(['a', 'c', 'b', 'd'])
  })
  it('seeds a later round from the ranking, best in the middle lanes', () => {
    const plan = seedRanking(['1', '2', '3', '4', '5', '6', '7', '8'].map((entryId) => ({ entryId, mark: null })), { heats: 1, lanes: 8, laneDraw: 'ranked', track: 'straight' }, () => 0)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    const lane = Object.fromEntries(plan.heats[0]!.map((p) => [p.entryId, p.position]))
    for (const id of ['1', '2', '3', '4']) expect([3, 4, 5, 6]).toContain(lane[id])
    for (const id of ['5', '6']) expect([2, 7]).toContain(lane[id])
    for (const id of ['7', '8']) expect([1, 8]).toContain(lane[id])
  })
})

describe('marks typed without a point', () => {
  it('puts the point and colon in', () => {
    expect(quickMark('1067', 'time')).toBe('10.67')
    expect(quickMark(' 987 ', 'time')).toBe('9.87')
    expect(quickMark('15234', 'time')).toBe('1:52.34')
    expect(quickMark('145012', 'time')).toBe('14:50.12')
    expect(quickMark('1023045', 'time')).toBe('1:02:30.45')
    expect(quickMark('745', 'distance')).toBe('7.45')
    expect(quickMark('5512', 'distance')).toBe('55.12')
  })
  it('leaves everything else as typed', () => {
    for (const t of ['10.6', '1:52', '95', '', 'x']) expect(quickMark(t, 'time')).toBe(t)
    expect(quickMark('7032', 'points')).toBe('7032')
    expect(quickMark('3012', 'time', true)).toBe('3012')
  })
})

describe('through by hand', () => {
  const ok = (entryId: string, mark: number, advance?: string): Result => ({ entryId, status: 'ok', mark, advance })
  it('adds, holds back and ranks a faller last', () => {
    const { marks, ranking } = qualify(
      [[ok('a', 10000), ok('b', 10100, '-'), ok('c', 10200), { entryId: 'd', status: 'dnf', mark: null, advance: 'Q' }], [ok('e', 10050, 'q'), ok('f', 10300)]],
      'time',
      1,
      1,
    )
    // e, put through by hand, comes on top of the one q the round gives (c).
    expect(Object.fromEntries(marks)).toEqual({ a: 'Q', d: 'Q', e: 'q', c: 'q' })
    expect(ranking).toEqual(['a', 'd', 'e', 'c'])
  })
})

describe('reaction times and feet', () => {
  it('reads reaction times', () => {
    expect(parseReaction('0.145')).toEqual({ ok: true, value: 145 })
    expect(parseReaction('.15')).toEqual({ ok: true, value: 150 })
    expect(parseReaction('145')).toEqual({ ok: true, value: 145 })
    expect(parseReaction('-0.05')).toEqual({ ok: true, value: -50 })
    expect(parseReaction('')).toEqual({ ok: true, value: null })
    expect(parseReaction('fast').ok).toBe(false)
    expect(parseReaction('.').ok).toBe(false)
  })
  it('converts to feet and inches, rounding down', () => {
    expect(feetInches(745)).toBe(`24' 5¼"`)
    expect(feetInches(890)).toBe(`29' 2¼"`)
    expect(feetInches(244)).toBe(`8' 0"`)
  })
})
