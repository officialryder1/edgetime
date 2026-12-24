import { describe, expect, it } from 'vitest'
import { clubError, clubKey, findClubs } from '@/lib/clubs'

const LIST = ['Edo Track Academy', "King's College", 'Lagos Sprint Academy']

describe('shared club list', () => {
  it('reads spellings of one club as the same club', () => {
    expect(clubKey('KINGS  COLLEGE')).toBe(clubKey("King's College"))
    expect(clubKey('École Sprint')).toBe('écolesprint')
  })
  it('finds clubs by any part of the name and knows an exact match', () => {
    expect(findClubs(LIST, 'academy').shown).toHaveLength(2)
    expect(findClubs(LIST, 'acad lag').shown).toEqual(['Lagos Sprint Academy'])
    expect(findClubs(LIST, 'kings college')).toEqual({ shown: ["King's College"], exact: "King's College" })
    expect(findClubs(LIST, '')).toEqual({ shown: LIST, exact: undefined })
  })
  it('refuses names the database would refuse', () => {
    expect(clubError('A')).toBeTruthy()
    expect(clubError('---')).toBeTruthy()
    expect(clubError('x'.repeat(81))).toBeTruthy()
    expect(clubError('Test School')).toBeUndefined()
  })
})
