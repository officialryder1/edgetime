import { describe, expect, it } from 'vitest'
import {
  advanceRule,
  CATEGORIES,
  categoryOrder,
  compareEvents,
  describeAgeRange,
  eventAllowed,
  eventFor,
  eventGroup,
  fitsSetting,
  programmeOf,
  parseAdvance,
  PROGRAMME,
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
    expect(describeAgeRange(null, null)).toBe('Any age')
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
    expect(eventFor('men', null)).toBe('Men')
  })

  it('list track before road before field', () => {
    expect(categoryOrder('sprint')).toBeLessThan(categoryOrder('road'))
    expect(categoryOrder('road')).toBeLessThan(categoryOrder('jump'))
  })
})

describe('compareEvents', () => {
  it('sorts by category, event, age group (events without one first), then women, men, mixed', () => {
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

describe('choosing events', () => {
  it('keeps one-gender events to that gender, and combined events out of mixed', () => {
    const allowed = (category: 'sprint' | 'combined', only_sex: 'men' | null) => (['men', 'women', 'mixed'] as const).filter((sex) => eventAllowed({ category, only_sex }, sex))
    expect(allowed('sprint', null)).toEqual(['men', 'women', 'mixed'])
    expect(allowed('sprint', 'men')).toEqual(['men'])
    expect(allowed('combined', null)).toEqual(['men', 'women'])
  })

  it('puts every kind of event in one group on the Events page', () => {
    const ids = PROGRAMME.flatMap((s) => s.groups.map((g) => g.id as string))
    expect(new Set(ids).size).toBe(ids.length)
    const group = (category: Parameters<typeof eventGroup>[0]['category'], uses_lanes = false, road_race_profile = false) => eventGroup({ category, uses_lanes, road_race_profile, sport: 'track_and_field', discipline: null })
    for (const { value } of CATEGORIES) for (const road of [false, true]) expect(ids).toContain(group(value, false, road))
    expect([group('relay', true), group('relay'), group('relay', false, true)]).toEqual(['sprint_relay', 'track_relay', 'road_relay'])
    expect([group('race_walk'), group('race_walk', false, true)]).toEqual(['track_walk', 'road_walk'])
  })

  it('lists another sport under its own headings', () => {
    const def = (discipline: string) => ({ category: 'sprint' as const, uses_lanes: false, road_race_profile: false, sport: 'cycling' as const, discipline })
    const section = programmeOf([def('Track (indoor)'), def('Track (indoor)'), def('Road (outdoor)')]).at(-1)!
    expect([section.label, section.groups.map((g) => g.label)]).toEqual(['Cycling', ['Track (indoor)', 'Road (outdoor)']])
    expect(section.groups.map((g) => g.id)).toEqual([eventGroup(def('Track (indoor)')), eventGroup(def('Road (outdoor)'))])
    expect(section.groups.every((g) => !g.id.includes(' '))).toBe(true)
  })
})

describe('indoor and outdoor meets', () => {
  const offered = (indoor: boolean) => ['60m', '60mH', '100m', '110mH', '200m', '200msh', 'HJ', 'SP', 'JT', '4x400m', '4x400msh', 'Pensh', 'Dec', 'Mar'].filter((c) => fitsSetting(c, indoor))
  it('offers what fits a hall indoors, and everything but short track outdoors', () => {
    expect(offered(true)).toEqual(['60m', '60mH', '200msh', 'HJ', 'SP', '4x400msh', 'Pensh'])
    expect(offered(false)).toEqual(['60m', '60mH', '100m', '110mH', '200m', 'HJ', 'SP', 'JT', '4x400m', 'Dec', 'Mar'])
  })
})
