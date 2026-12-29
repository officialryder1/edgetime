import { describe, expect, it } from 'vitest'
import { AWAY_SECONDS, isAway } from '@/lib/auth/away'

const now = 1_800_000_000
const signedIn = (secondsAgo: number) => ({ iat: now, amr: [{ method: 'password', timestamp: now - secondsAgo }] })

describe('isAway', () => {
  it('keeps anyone who was active within the limit', () => {
    expect(isAway(true, signedIn(AWAY_SECONDS * 50), now)).toBe(false)
  })
  it('keeps someone who has only just signed in, before the cookie is set', () => {
    expect(isAway(false, signedIn(5), now)).toBe(false)
  })
  it('signs out once the limit has passed, even with a freshly refreshed token', () => {
    expect(isAway(false, signedIn(AWAY_SECONDS - 1), now)).toBe(false)
    expect(isAway(false, signedIn(AWAY_SECONDS), now)).toBe(true)
  })
  it('uses the newest sign-in, and the token time when none is given', () => {
    expect(isAway(false, { iat: now, amr: [...signedIn(99_999).amr, ...signedIn(10).amr] }, now)).toBe(false)
    expect(isAway(false, { iat: now - 10 }, now)).toBe(false)
    expect(isAway(false, {}, now)).toBe(true)
  })
})
