import { describe, expect, it } from 'vitest'
import {
  advanceRule,
  categoryOrder,
  compareEvents,
  describeAgeRange,
  eventFor,
  parseAdvance,
  roundAdvances,
  roundOrder,
  validateAgeGroup,
} from '@/lib/events'

describe('rounds', () => {
  it('run in order: qualification and heats before semis before finals', () => {
    expect(roundOrder('heat')).toBeLessThan(roundOrder('semifinal'))
    expect(roundOrder('semifinal')).toBeLessThan(roundOrder('final_b'))
    expect(roundOrder('final_b')).toBeLessThan(roundOrder('final'))
  })

  it('only non-final rounds send athletes on', () => {
    expect(roundAdvances('heat')).toBe(true)
    expect(roundAdvances('final')).toBe(false)
    expect(roundAdvances('final_b')).toBe(false)
  })

  it('write Q and q the way officials do', () => {
    expect(advanceRule(3, 2)).toBe('Q 3 + q 2')
    expect(advanceRule(2, null)).toBe('Q 2')
    expect(advanceRule(null, null)).toBeNull()
  })

  it('accept only whole numbers 1 to 99 for Q and q', () => {
    expect(parseAdvance('')).toBeNull()
    expect(parseAdvance('3')).toBe(3)
    expect(parseAdvance('0')).toBeUndefined()
    expect(parseAdvance('100')).toBeUndefined()
    expect(parseAdvance('2.5')).toBeUndefined()
    expect(parseAdvance('-1')).toBeUndefined()
  })
})

describe('age groups', () => {
  it('describe ranges (the day ages count on is the meet’s setting)', () => {
    expect(describeAgeRange(null, null)).toBe('All ages')
    expect(describeAgeRange(null, 19)).toBe('19 or younger')
    expect(describeAgeRange(35, null)).toBe('35 or older')
  })

  it('validate custom groups', () => {
    expect(validateAgeGroup('U12', '', '11')).toEqual({ ok: true, name: 'U12', minAge: null, maxAge: 11 })
    const bad = validateAgeGroup('', 'ten', '5')
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(Object.keys(bad.fieldErrors).sort()).toEqual(['minAge', 'name'])
    const reversed = validateAgeGroup('Odd', '20', '18')
    expect(!reversed.ok && reversed.fieldErrors.maxAge).toMatch(/at least the youngest/)
  })
})

describe('labels', () => {
  it('say who an event is for', () => {
    expect(eventFor('women', 'U20')).toBe('Women, U20')
    expect(eventFor('men', null)).toBe('Men, all ages')
  })

  it('list track before road before field', () => {
    expect(categoryOrder('sprint')).toBeLessThan(categoryOrder('road'))
    expect(categoryOrder('road')).toBeLessThan(categoryOrder('jump'))
  })
})

describe('compareEvents', () => {
  it('sorts by category, event, age group (all ages first), then women, men, mixed', () => {
    const e = (category: 'sprint' | 'relay' | 'jump', event: number, group: number | null, sex: 'women' | 'men' | 'mixed') => ({
      sex,
      age_groups: group === null ? null : { sort_order: group },
      event_definitions: { category, sort_order: event },
    })
    const programme = [
      e('sprint', 1, null, 'women'),
      e('sprint', 1, null, 'men'),
      e('sprint', 1, 0, 'women'),
      e('sprint', 1, 10, 'women'),
      e('sprint', 2, null, 'women'),
      e('relay', 0, null, 'men'),
      e('relay', 0, null, 'mixed'),
      e('jump', 0, null, 'women'),
    ]
    expect([...programme].reverse().sort(compareEvents)).toEqual(programme)
  })
})
