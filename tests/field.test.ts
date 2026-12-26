import { describe, expect, it } from 'vitest'
import { afterRetired, attemptText, failuresInARow, heightResult, mergeAttempts, readAttempt, readCell, readHeights, seriesResult, type Attempt } from '@/lib/field'
import { placeResults, qualify } from '@/lib/results'

const m = (cm: number, wind: number | null = null): Attempt => ({ outcome: 'mark', mark: cm, wind })
const X: Attempt = { outcome: 'foul', mark: null, wind: null }
const P: Attempt = { outcome: 'pass', mark: null, wind: null }

describe('horizontal series', () => {
  it('reads marks, fouls and passes', () => {
    expect(readAttempt('7.45 +1.2', true)).toEqual({ ok: true, value: { outcome: 'mark', mark: 745, wind: 1.2 } })
    expect(readAttempt('7.45/-0.4', true)).toEqual({ ok: true, value: { outcome: 'mark', mark: 745, wind: -0.4 } })
    expect(readAttempt('X', true)).toEqual({ ok: true, value: X })
    expect(readAttempt('–', true)).toEqual({ ok: true, value: P })
    expect(readAttempt('', true)).toEqual({ ok: true, value: null })
    expect(readAttempt('14.20', false)).toEqual({ ok: true, value: { outcome: 'mark', mark: 1420, wind: null } })
    expect(readAttempt('14.20 +1.0', false).ok).toBe(false)
    expect(readAttempt('abc', true).ok).toBe(false)
    expect(attemptText({ outcome: 'mark', mark: 745, wind: 1.2 }, { ascii: true })).toBe('7.45 +1.2')
  })

  it('takes the best mark with its wind and keeps the others for ties', () => {
    expect(seriesResult([m(721, 0.5), X, m(735, 2.4), P, m(740, 1.1), X])).toEqual({ status: 'ok', mark: 740, wind: 1.1, tiebreak: [735, 721] })
  })

  it('is NM with only fouls and passes, and nothing before the first attempt', () => {
    expect(seriesResult([X, P, X])).toEqual({ status: 'nm', mark: null, wind: null, tiebreak: null })
    expect(seriesResult([null, null])).toBeNull()
  })

  it('breaks ties on the second-best mark', () => {
    const a = { entryId: 'a', status: 'ok' as const, mark: 740, tiebreak: [721] }
    const b = { entryId: 'b', status: 'ok' as const, mark: 740, tiebreak: [735] }
    const c = { entryId: 'c', status: 'ok' as const, mark: 740, tiebreak: [735] }
    const places = placeResults([a, b, c], 'distance')
    expect([places.get('b'), places.get('c'), places.get('a')]).toEqual([1, 1, 3])
  })
})

describe('retired', () => {
  const R: Attempt = { outcome: 'retired', mark: null, wind: null }
  it('keeps the marks made before', () => {
    expect(readAttempt('R', true)).toEqual({ ok: true, value: R })
    expect(attemptText(R)).toBe('r')
    expect(seriesResult([m(700), X, R])).toMatchObject({ status: 'ok', mark: 700 })
    expect(seriesResult([X, R])?.status).toBe('nm')
    expect(readCell('XR')).toEqual({ ok: true, value: 'xr' })
    expect(heightResult([{ height: 150, tries: 'o' }, { height: 155, tries: 'xr' }])).toMatchObject({ mark: 150, tiebreak: [0, 0] })
  })
  it('allows nothing after it', () => {
    expect(afterRetired(['o', 'xr', null])).toBe(false)
    expect(afterRetired(['o', 'xr', null, 'o'])).toBe(true)
    expect(afterRetired(['7.00', 'X', ''])).toBe(false)
  })
})

describe('vertical events', () => {
  it('reads cells', () => {
    expect(readCell(' XO ')).toEqual({ ok: true, value: 'xo' })
    expect(readCell('–')).toEqual({ ok: true, value: '-' })
    expect(readCell('xox').ok).toBe(false)
  })

  it('counts failures in a row across heights', () => {
    expect(failuresInARow(['o', 'xx-', 'x'])).toBe(3)
    expect(failuresInARow(['xo', 'x-', 'o'])).toBe(0)
  })

  it('uses countback for ties', () => {
    const a = heightResult([{ height: 150, tries: 'o' }, { height: 155, tries: 'xo' }, { height: 160, tries: 'xxx' }])
    const b = heightResult([{ height: 150, tries: 'xo' }, { height: 155, tries: 'o' }, { height: 160, tries: 'xxx' }])
    const c = heightResult([{ height: 150, tries: 'o' }, { height: 155, tries: 'xxo' }, { height: 160, tries: 'xxx' }])
    expect(a).toEqual({ status: 'ok', mark: 155, wind: null, tiebreak: [1, 1] })
    expect(b?.tiebreak).toEqual([0, 1])
    const places = placeResults(
      [
        { entryId: 'a', ...a! },
        { entryId: 'b', ...b! },
        { entryId: 'c', ...c! },
      ],
      'height',
    )
    expect([places.get('b'), places.get('a'), places.get('c')]).toEqual([1, 2, 3])
  })

  it('is NM when nothing was cleared', () => {
    expect(heightResult([{ height: 150, tries: 'xxx' }])?.status).toBe('nm')
  })

  it('reads bar heights that go up', () => {
    expect(readHeights('1.50 1.55, 1.60')).toEqual({ ok: true, value: [150, 155, 160] })
    expect(readHeights('1.60 1.55').ok).toBe(false)
  })
})

describe('qualification with tie-breaks', () => {
  it('a tie broken by the next mark does not take an extra qualifier', () => {
    const heat = [
      { entryId: 'a', status: 'ok' as const, mark: 700, tiebreak: [690] },
      { entryId: 'b', status: 'ok' as const, mark: 700, tiebreak: [650] },
    ]
    expect([...qualify([heat], 'distance', null, 1).marks.keys()]).toEqual(['a'])
  })
})

describe('changed boxes put into the saved attempts', () => {
  const jump = (n: number, mark: number, wind: number | null = null) => ({ attempt_no: n, height: null, outcome: 'mark', mark, wind })
  const bar = (height: number, outcome: string) => ({ attempt_no: null, height, outcome, mark: null, wind: null })

  it('keeps an attempt someone else saved meanwhile', () => {
    const merged = mergeAttempts('distance', [jump(1, 600), jump(2, 650, 1.2)], { a3: '6.10' }, true)
    expect(merged.ok && merged.value.attempts.map((a) => a.mark)).toEqual([600, 650, 610])
    expect(merged.ok && merged.value.result).toEqual({ status: 'ok', mark: 650, wind: 1.2, tiebreak: [610, 600] })
  })

  it('corrects and takes back the boxes named', () => {
    const merged = mergeAttempts('distance', [jump(1, 600), jump(2, 650)], { a1: 'x', a2: '' }, false)
    expect(merged.ok && merged.value).toEqual({ attempts: [{ attempt_no: 1, height: null, outcome: 'foul', mark: null, wind: null }], result: { status: 'nm', mark: null, wind: null, tiebreak: null } })
    expect(mergeAttempts('distance', [jump(1, 600)], { a1: '' }, false)).toEqual({ ok: true, value: { attempts: [], result: null } })
  })

  it('checks the rules against all attempts, not only the changed ones', () => {
    expect(mergeAttempts('distance', [jump(3, 600)], { a2: 'r' }, false).ok).toBe(false)
    expect(mergeAttempts('height', [bar(150, 'xxx')], { 'h:155': 'o' }, false).ok).toBe(false)
    expect(mergeAttempts('height', [bar(155, 'xo')], { 'h:150': 'xxx' }, false).ok).toBe(false)
    const merged = mergeAttempts('height', [bar(155, 'xo')], { 'h:150': 'o' }, false)
    expect(merged.ok && merged.value.result).toEqual({ status: 'ok', mark: 155, wind: null, tiebreak: [1, 1] })
  })

  it('refuses boxes of another kind of event', () => {
    expect(mergeAttempts('distance', [], { 'h:150': 'o' }, false).ok).toBe(false)
    expect(mergeAttempts('distance', [], { a11: '6.00' }, false).ok).toBe(false)
  })
})
