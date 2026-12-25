import { describe, expect, it } from 'vitest'
import { marksAsked, readMarks, standardMet, standardText } from '@/lib/registration-marks'

const RACE = { result_type: 'time' as const, road_race_profile: false }
const JUMP = { result_type: 'distance' as const, road_race_profile: false }
const none = { ask_pb: false, ask_sb: false, ask_seed: false }
const form = (values: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(values)) f.set(k, v)
  return f
}

describe('marks asked when signing up', () => {
  it('asks for a best when the event has a standard, even if the meet does not', () => {
    expect(marksAsked(none, null)).toEqual([])
    expect(marksAsked(none, 11500)).toEqual(['pb'])
    expect(marksAsked({ ...none, ask_sb: true }, 11500)).toEqual(['sb'])
    expect(marksAsked({ ask_pb: true, ask_sb: true, ask_seed: true }, null)).toEqual(['pb', 'sb', 'seed'])
  })
  it('reads what was typed, leaves out empty boxes and refuses nonsense', () => {
    expect(readMarks(form({ 'pb:x': '1085', 'sb:x': '', 'seed:x': '10,9' }), 'x', RACE)).toEqual({ pb: 10850, seed: '10.9' })
    expect(readMarks(form({ 'pb:x': '7.45' }), 'x', JUMP)).toEqual({ pb: 745 })
    expect(readMarks(form({ 'pb:x': 'fast' }), 'x', RACE)).toBeNull()
    expect(readMarks(form({ 'seed:x': '10.855' }), 'x', RACE)).toBeNull()
  })
  it('compares the better best with the standard', () => {
    expect(standardMet(null, null, null, 'time')).toBe('met')
    expect(standardMet(11500, null, null, 'time')).toBe('none')
    expect(standardMet(11500, 11400, 11900, 'time')).toBe('met')
    expect(standardMet(11500, 11510, null, 'time')).toBe('below')
    expect(standardMet(600, 590, 600, 'distance')).toBe('met')
    expect(standardMet(600, 599, null, 'distance')).toBe('below')
  })
  it('says a standard in words', () => {
    expect(standardText(11500, RACE)).toBe('11.50 or faster')
    expect(standardText(600, JUMP)).toBe('6.00 or further')
  })
})
