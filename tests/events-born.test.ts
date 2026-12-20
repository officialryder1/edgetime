import { describe, expect, it } from 'vitest'
import { ageDate, ageOn, bornIn } from '@/lib/events'

describe('bornIn', () => {
  it('turns ages on 31 December into birth years', () => {
    expect(bornIn(null, 19, '2027-12-31')).toBe('Born 2008 or later') // U20: 19 on 31 Dec 2027
    expect(bornIn(35, null, '2027-12-31')).toBe('Born 1992 or earlier')
    expect(bornIn(16, 17, '2027-12-31')).toBe('Born 2010 to 2011')
    expect(bornIn(null, null, '2027-12-31')).toBe('Any age')
  })
  it('gives birth dates when ages count on another day', () => {
    // U18 on 6 March 2027: 17 or younger that day, so born after 6 March 2009.
    expect(bornIn(null, 17, '2027-03-06')).toBe('Born 7 Mar 2009 or later')
    expect(bornIn(35, null, '2027-03-06')).toBe('Born 6 Mar 1992 or earlier')
    expect(bornIn(16, 17, '2027-03-06')).toBe('Born 7 Mar 2009 to 6 Mar 2011')
  })
})

describe('ageOn (mirrors Postgres age())', () => {
  it('counts whole years, the birthday itself included', () => {
    expect(ageOn('2009-03-06', '2027-03-06')).toBe(18)
    expect(ageOn('2009-03-07', '2027-03-06')).toBe(17)
    expect(ageOn('2009-12-31', '2027-12-31')).toBe(18)
    expect(ageOn('2009-01-01', '2027-12-31')).toBe(18)
  })
})

describe('ageDate (mirrors private.age_date)', () => {
  const meet = { starts_at: '2027-03-06T08:00:00Z', timezone: 'Africa/Lagos', age_date: null }
  it('picks the day for each rule', () => {
    expect(ageDate({ ...meet, age_counted: 'year_end' })).toBe('2027-12-31')
    expect(ageDate({ ...meet, age_counted: 'first_day' })).toBe('2027-03-06')
    expect(ageDate({ ...meet, age_counted: 'date', age_date: '2027-01-01' })).toBe('2027-01-01')
  })
  it('uses the meet’s own time zone for its first day', () => {
    // 23:30 UTC on 31 Dec is already 1 January in Lagos (UTC+1).
    expect(ageDate({ starts_at: '2026-12-31T23:30:00Z', timezone: 'Africa/Lagos', age_date: null, age_counted: 'first_day' })).toBe('2027-01-01')
  })
})
