import { describe, expect, it } from 'vitest'
import { countdown, dateSpan, dayOf, isOn, splitMeets, startDayMonth } from '@/lib/fixture-dates'

const lagos = (startsAt: string, endsAt: string) => ({ startsAt, endsAt, timeZone: 'Africa/Lagos' })

describe('front page lists', () => {
  const meet = (id: string, startsAt: string, endsAt: string) => ({ id, ...lagos(startsAt, endsAt) })
  const meets = [
    meet('later', '2027-04-01T08:00:00Z', '2027-04-01T17:00:00Z'),
    meet('old', '2027-01-01T08:00:00Z', '2027-01-01T17:00:00Z'),
    meet('next', '2027-03-06T08:00:00Z', '2027-03-06T17:00:00Z'),
    meet('recent', '2027-02-01T08:00:00Z', '2027-02-01T17:00:00Z'),
  ]
  const ids = (now: string) => {
    const s = splitMeets(meets, new Date(now))
    return [s.upcoming.map((m) => m.id), s.finished.map((m) => m.id)]
  }

  it('puts the soonest first, and moves a meet to the top of the finished ones when it ends', () => {
    expect(ids('2027-03-01T00:00:00Z')).toEqual([['next', 'later'], ['recent', 'old']])
    expect(ids('2027-03-06T12:00:00Z')).toEqual([['next', 'later'], ['recent', 'old']])
    expect(ids('2027-03-06T17:00:01Z')).toEqual([['later'], ['next', 'recent', 'old']])
  })

  it('counts down in days, then in hours, minutes and seconds', () => {
    const at = (now: string) => countdown(meets[2]!, new Date(now))
    expect(at('2027-03-04T07:00:00Z')).toBe('Starts in 2 days 1 hour')
    expect(at('2027-03-05T08:00:00Z')).toBe('Starts in 1 day')
    expect(at('2027-03-05T08:00:01Z')).toBe('Starts in 23h 59m 59s')
    expect(at('2027-03-06T07:59:55Z')).toBe('Starts in 0h 00m 05s')
  })
})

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
