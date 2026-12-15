import { describe, expect, it } from 'vitest'
import { safeNextPath, validateEmail, validateNewPassword, validatePhone } from '@/lib/auth/validation'

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/account')).toBe('/account')
    expect(safeNextPath('/competitions/abc?tab=results')).toBe('/competitions/abc?tab=results')
  })
  it('rejects other sites and odd values', () => {
    expect(safeNextPath('https://evil.example')).toBe('/competitions')
    expect(safeNextPath('//evil.example')).toBe('/competitions')
    expect(safeNextPath('/\\evil.example')).toBe('/competitions')
    expect(safeNextPath(null)).toBe('/competitions')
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
  it('checks phone like the database does', () => {
    expect(validatePhone('')).toBeUndefined()
    expect(validatePhone('+234 803 000 0000')).toBeUndefined()
    expect(validatePhone('call me')).toBeDefined()
  })
})
