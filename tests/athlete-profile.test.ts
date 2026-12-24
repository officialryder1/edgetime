import { describe, expect, it } from 'vitest'
import { readOnboarding, toValues } from '@/lib/athlete-profile'

const form = (over: Record<string, string> = {}) => {
  const f = new FormData()
  const base = { first_name: ' Ada ', last_name: 'Okon', dob_day: '14', dob_month: '5', dob_year: '2008', sex: 'female', club: '', country: 'ng' }
  Object.entries({ ...base, ...over }).forEach(([k, v]) => f.set(k, v))
  return f
}
const today = new Date('2026-12-15T12:00:00Z')

describe('onboarding form', () => {
  it('gives the row to save', () => {
    const r = readOnboarding(form({ club: '  Lagos   Striders ' }), today)
    expect(r.ok && r.row).toEqual({ first_name: 'Ada', last_name: 'Okon', date_of_birth: '2008-05-14', sex: 'female', club: 'Lagos Striders', country_code: 'NG' })
  })

  it('reads a saved athlete back as the same answers', () => {
    const r = readOnboarding(form({ club: 'Lagos Striders' }), today)
    expect(r.ok && toValues(r.row)).toEqual(r.values)
  })

  it('keeps an empty club as none', () => {
    const r = readOnboarding(form(), today)
    expect(r.ok && r.row.club).toBe(null)
  })

  it('refuses dates that do not exist or are in the future', () => {
    const dob = (d: string, m: string, y: string) => {
      const r = readOnboarding(form({ dob_day: d, dob_month: m, dob_year: y }), today)
      return r.ok ? 'ok' : r.fieldErrors.dob
    }
    expect(dob('31', '4', '2010')).toBe('That date does not exist.')
    expect(dob('29', '2', '2010')).toBe('That date does not exist.')
    expect(dob('29', '2', '2012')).toBe('ok')
    expect(dob('15', '12', '2026')).toBe('ok')
    expect(dob('16', '12', '2026')).toBe('That date is in the future.')
    expect(dob('', '12', '2000')).toBe('Choose the day, month and year.')
    expect(dob('1', '1', '1899')).toBe('That date does not exist.')
  })

  it('needs both names and a sex it knows', () => {
    const r = readOnboarding(form({ first_name: '', sex: 'other' }), today)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.fieldErrors.first_name).toBe('Enter this name.')
    expect(r.fieldErrors.sex).toBe('Choose one.')
  })

  it('needs a country it knows', () => {
    const r = readOnboarding(form({ country: 'XX' }), today)
    expect(r.ok ? 'ok' : r.fieldErrors.country).toBe('Choose a country.')
  })
})
