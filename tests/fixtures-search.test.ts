import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const { searchFilter } = await import('@/lib/fixtures')

describe('searching competitions', () => {
  it('looks in the name, the venue and the city', () => {
    expect(searchFilter('  Benin   Open ')).toBe('name.ilike."%Benin Open%",search_names.ilike."%Benin Open%",venue_name.ilike."%Benin Open%",city.ilike."%Benin Open%"')
  })

  it('drops characters that mean something in the filter', () => {
    expect(searchFilter('a","status.eq.draft)%_\\*')).toBe(searchFilter('a status.eq.draft'))
    expect(searchFilter('St. Mary’s U-20')).toContain('%St. Mary’s U-20%')
    expect(searchFilter('%%')).toBeNull()
  })
})
