import { describe, expect, it } from 'vitest'
import { postedAt } from '@/lib/news'

describe('postedAt', () => {
  it('shows the time in the meet’s own time zone', () => {
    expect(postedAt('2026-12-18T13:05:00Z', 'Africa/Lagos')).toBe('18 Dec 2026, 14:05')
  })
  it('moves to the next day across midnight', () => {
    expect(postedAt('2026-12-18T23:30:00Z', 'Africa/Lagos')).toBe('19 Dec 2026, 00:30')
  })
})
