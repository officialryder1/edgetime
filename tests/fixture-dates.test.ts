import { describe, expect, it } from 'vitest'
import { dateSpan, dayOf, isOn, startDayMonth } from '@/lib/fixture-dates'

const lagos = (startsAt: string, endsAt: string) => ({ startsAt, endsAt, timeZone: 'Africa/Lagos' })

describe('competition dates', () => {
  it('writes a span in the venue time zone', () => {
    expect(dateSpan(lagos('2027-03-06T08:00:00Z', '2027-03-06T17:00:00Z'))).toBe('6 Mar')
    expect(dateSpan(lagos('2027-03-06T08:00:00Z', '2027-03-07T17:00:00Z'))).toBe('6 to 7 Mar')
    expect(dateSpan(lagos('2027-03-30T08:00:00Z', '2027-04-02T17:00:00Z'))).toBe('30 Mar to 2 Apr')
    // 23:30 UTC on the 5th is already the 6th in Lagos.
    expect(dateSpan(lagos('2027-03-05T23:30:00Z', '2027-03-06T17:00:00Z'))).toBe('6 Mar')
  })

  it('adds the year the meet ends in', () => {
    expect(dateSpan(lagos('2027-03-06T08:00:00Z', '2027-03-07T17:00:00Z'), true)).toBe('6 to 7 Mar 2027')
    expect(dateSpan(lagos('2026-12-30T08:00:00Z', '2027-01-02T17:00:00Z'), true)).toBe('30 Dec to 2 Jan 2027')
  })

  it('knows when a meet is on', () => {
    const meet = lagos('2027-03-06T08:00:00Z', '2027-03-08T17:00:00Z')
    expect(isOn(meet, new Date('2027-03-06T07:59:00Z'))).toBe(false)
    expect(isOn(meet, new Date('2027-03-07T03:00:00Z'))).toBe(true)
    expect(isOn(meet, new Date('2027-03-08T17:01:00Z'))).toBe(false)
  })

  it('counts the day of a meet that is on', () => {
    const meet = lagos('2027-03-06T08:00:00Z', '2027-03-08T17:00:00Z')
    expect(dayOf(meet, new Date('2027-03-06T10:00:00Z'))).toBe('Day 1 of 3')
    expect(dayOf(meet, new Date('2027-03-07T23:30:00Z'))).toBe('Day 3 of 3')
    expect(dayOf(lagos('2027-03-06T08:00:00Z', '2027-03-06T17:00:00Z'), new Date('2027-03-06T10:00:00Z'))).toBeNull()
  })

  it('gives the start day and month in the venue time zone', () => {
    expect(startDayMonth(lagos('2027-03-05T23:30:00Z', '2027-03-06T17:00:00Z'))).toEqual({ day: '6', month: 'Mar' })
  })
})
