import { describe, expect, it } from 'vitest'
import { refusalMessage } from '@/lib/registration'

describe('registration refusals', () => {
  it('explains them in plain words', () => {
    expect(refusalMessage('registration_closed')).toBe('Registration for this competition has closed.')
    expect(refusalMessage('something else')).toBe('Your request could not be sent. Try again.')
    expect(refusalMessage(undefined)).toBe('Your request could not be sent. Try again.')
  })
})
