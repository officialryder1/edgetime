import { describe, expect, it } from 'vitest'
import { eligibility, listName, parseEntryMark, tidy, validateAthlete, validateClub } from '@/lib/athletes'

const open = { sex: 'women' as const, isRelay: false, hasAgeGroup: false, minAge: null, maxAge: null }
const u20 = { sex: 'women' as const, isRelay: false, hasAgeGroup: true, minAge: null, maxAge: 19 }

describe('eligibility (mirrors the database guard)', () => {
  it('lets a woman with no birth date into an open women’s event', () => {
    expect(eligibility({ sex: 'female', dateOfBirth: null }, open, '2027-12-31')).toEqual({ ok: true })
  })
  it('keeps men out of women’s events', () => {
    expect(eligibility({ sex: 'male', dateOfBirth: null }, open, '2027-12-31').ok).toBe(false)
  })
  it('checks age groups on 31 December and needs a birth date', () => {
    expect(eligibility({ sex: 'female', dateOfBirth: '2008-06-01' }, u20, '2027-12-31').ok).toBe(true)
    expect(eligibility({ sex: 'female', dateOfBirth: '2007-06-01' }, u20, '2027-12-31')).toMatchObject({ ok: false, reason: /Too old \(20/ })
    expect(eligibility({ sex: 'female', dateOfBirth: null }, u20, '2027-12-31')).toMatchObject({ ok: false, reason: /date of birth/ })
  })
  it('counts age on the meet’s own date when it has one', () => {
    // 20th birthday on 1 June 2027: too old for U20 on 31 December, still 19 on a 6 March meet day.
    expect(eligibility({ sex: 'female', dateOfBirth: '2007-06-01' }, u20, '2027-03-06').ok).toBe(true)
    expect(eligibility({ sex: 'female', dateOfBirth: '2007-03-06' }, u20, '2027-03-06')).toMatchObject({ ok: false, reason: /Too old \(20 on 6 March 2027/ })
  })
  it('lets anyone into an age group without limits, and nobody into relays', () => {
    expect(eligibility({ sex: 'female', dateOfBirth: null }, { ...u20, maxAge: null }, '2027-12-31').ok).toBe(true)
    expect(eligibility({ sex: 'female', dateOfBirth: null }, { ...open, isRelay: true }, '2027-12-31').ok).toBe(false)
  })
})

describe('entry marks', () => {
  it('accept times, distances and points as officials write them', () => {
    expect(parseEntryMark('10.45')).toBe('10.45')
    expect(parseEntryMark('1:52.30')).toBe('1:52.30')
    expect(parseEntryMark('2:10:05')).toBe('2:10:05')
    expect(parseEntryMark('7,82')).toBe('7.82')
    expect(parseEntryMark('8234')).toBe('8234')
    expect(parseEntryMark('')).toBeNull()
  })
  it('refuse anything else', () => {
    expect(parseEntryMark('fast')).toBeUndefined()
    expect(parseEntryMark('10.456')).toBeUndefined()
    expect(parseEntryMark('1:5')).toBeUndefined()
  })
})

describe('athlete and club input', () => {
  const base = { firstName: ' Ada ', lastName: 'Okafor', sex: 'female', dateOfBirth: '2008-06-01', countryCode: 'NG', clubId: '' }
  it('tidies names and keeps optional fields empty as null', () => {
    const r = validateAthlete(base, '2026-12-15')
    expect(r).toEqual({
      ok: true,
      row: { first_name: 'Ada', last_name: 'Okafor', sex: 'female', date_of_birth: '2008-06-01', country_code: 'NG', club_id: null },
    })
  })
  it('refuse a future birth date, a missing name and an unknown sex', () => {
    const r = validateAthlete({ ...base, firstName: '', sex: 'x', dateOfBirth: '2030-01-01' }, '2026-12-15')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort()).toEqual(['dateOfBirth', 'firstName', 'sex'])
  })
  it('need a birth date, except when support corrects an athlete without one', () => {
    expect(validateAthlete({ ...base, dateOfBirth: '' }, '2026-12-15')).toEqual({ ok: false, fieldErrors: { dateOfBirth: 'Enter their date of birth.' } })
    expect(validateAthlete({ ...base, dateOfBirth: '' }, '2026-12-15', false)).toMatchObject({ ok: true, row: { date_of_birth: null } })
  })
  it('upper-case club short names', () => {
    expect(validateClub('Lagos  Sprinters', 'lagsp')).toEqual({ ok: true, name: 'Lagos Sprinters', shortName: 'LAGSP' })
    expect(validateClub('L', '').ok).toBe(false)
  })
  it('print names the way start lists do', () => {
    expect(listName('Ada', 'Okafor')).toBe('Ada OKAFOR')
    expect(listName('mary-jane ANNE', "o'neil")).toBe("Mary-Jane Anne O'NEIL")
    expect(listName('Ada', 'grace OKAFOR')).toBe('Ada Grace OKAFOR')
    expect(listName('Ada', 'Grace Ife Okafor')).toBe('Ada Grace Ife OKAFOR')
    expect(listName('Pieter', 'van der Berg')).toBe('Pieter VAN DER BERG')
    expect(listName('Ana', 'Rosa de Silva')).toBe('Ana Rosa DE SILVA')
    expect(listName('Myself', '')).toBe('Myself')
    expect(tidy('  a   b ')).toBe('a b')
  })
})
