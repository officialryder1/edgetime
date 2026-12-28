import { describe, expect, it } from 'vitest'
import { safeNextPath, validateEmail, validateNewPassword, validatePasswordChange, validatePhone } from '@/lib/auth/validation'

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/account')).toBe('/account')
    expect(safeNextPath('/competitions/abc?tab=results')).toBe('/competitions/abc?tab=results')
  })
  it('rejects other sites and odd values', () => {
    expect(safeNextPath('https://evil.example')).toBe('')
    expect(safeNextPath('//evil.example')).toBe('')
    expect(safeNextPath('/\\evil.example')).toBe('')
    // Browsers remove tabs and line breaks, which would turn these into //evil.example.
    expect(safeNextPath('/\t/evil.example')).toBe('')
    expect(safeNextPath('/\n/evil.example')).toBe('')
    expect(safeNextPath('/\r/evil.example')).toBe('')
    expect(safeNextPath('/\t\\evil.example')).toBe('')
    expect(safeNextPath(null)).toBe('')
    expect(safeNextPath('', '/')).toBe('/')
  })
})

describe('validators', () => {
  it('checks email', () => {
    expect(validateEmail('coach@club.ng')).toBeUndefined()
    expect(validateEmail('')).toBeDefined()
    expect(validateEmail('not-an-email')).toBeDefined()
  })
  it('checks password length', () => {
    expect(validateNewPassword('short')).toBeDefined()
    expect(validateNewPassword('long enough pass')).toBeUndefined()
    expect(validateNewPassword('x'.repeat(73))).toBeDefined()
  })
  it('checks a password change', () => {
    const errors = (...a: [string, string, string]) => Object.entries(validatePasswordChange(...a)).filter(([, v]) => v).map(([k]) => k)
    expect(errors('old password 1', 'new password 1', 'new password 1')).toEqual([])
    expect(errors('', 'new password 1', 'new password 1')).toEqual(['current'])
    expect(errors('old password 1', 'short', 'other')).toEqual(['password'])
    expect(errors('old password 1', 'old password 1', 'old password 1')).toEqual(['password'])
    expect(errors('old password 1', 'new password 1', 'new password 2')).toEqual(['repeat'])
  })
  it('checks phone like the database does', () => {
    expect(validatePhone('')).toBeUndefined()
    expect(validatePhone('+234 803 000 0000')).toBeUndefined()
    expect(validatePhone('call me')).toBeDefined()
  })
})
