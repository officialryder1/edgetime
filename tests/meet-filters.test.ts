import { describe, expect, it } from 'vitest'
import { overlapsDays } from '@/lib/fixture-dates'
import { filtersHref, quickRange, readFilters } from '@/lib/meet-filters'

const read = (o: Record<string, unknown>) => readFilters((n) => o[n])

describe('meet filters', () => {
  it('keeps only what it knows', () => {
    expect(read({ q: ' Benin ', country: 'NG', sort: 'newest', from: '2027-01-01', to: '2027-02-01', entries: 'open' })).toEqual({
      q: 'Benin', country: 'NG', sort: 'newest', from: '2027-01-01', to: '2027-02-01', entries: 'open',
    })
    expect(read({ q: ['a'], country: 'NG,GH', sort: 'x', from: '2027-02-31', to: '0002-01-01', entries: 'yes' })).toEqual({
      q: '', country: '', sort: 'recent', from: '', to: '', entries: '',
    })
  })

  it('swaps dates the wrong way round', () => {
    expect(read({ from: '2027-02-01', to: '2027-01-01' })).toMatchObject({ from: '2027-01-01', to: '2027-02-01' })
  })

  it('writes a short address', () => {
    expect(filtersHref(read({}))).toBe('/results')
    expect(filtersHref(read({ country: 'NG', from: '2027-01-01' }))).toBe('/results?country=NG&from=2027-01-01')
  })

  it('counts quick ranges from today', () => {
    expect(quickRange('Today', '2026-12-24')).toEqual({ from: '2026-12-24', to: '2026-12-24' })
    expect(quickRange('Next week', '2026-12-28')).toEqual({ from: '2026-12-28', to: '2027-01-04' })
    expect(quickRange('Previous week', '2027-01-03')).toEqual({ from: '2026-12-27', to: '2027-01-03' })
    expect(quickRange('Next month', '2027-01-31')).toEqual({ from: '2027-01-31', to: '2027-02-28' })
    expect(quickRange('Previous month', '2027-01-15')).toEqual({ from: '2026-12-15', to: '2027-01-15' })
  })

  it('finds a meet on any of its days, in the venue calendar', () => {
    // 23:30 UTC on the 5th is already the 6th in Lagos.
    const meet = { startsAt: '2027-03-05T23:30:00Z', endsAt: '2027-03-08T17:00:00Z', timeZone: 'Africa/Lagos' }
    expect(overlapsDays(meet, '2027-03-07', '2027-03-07')).toBe(true)
    expect(overlapsDays(meet, '', '2027-03-05')).toBe(false)
    expect(overlapsDays(meet, '2027-03-09', '')).toBe(false)
    expect(overlapsDays(meet, '', '')).toBe(true)
  })
})
