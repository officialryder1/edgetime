import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const { hashInviteToken, isInviteTokenShape, newInviteToken } = await import('@/lib/invitations')

describe('invitation tokens', () => {
  it('are 256-bit, url-safe and unique', () => {
    const a = newInviteToken()
    const b = newInviteToken()
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(isInviteTokenShape(a.token)).toBe(true)
    expect(a.token).not.toBe(b.token)
  })

  it('store a SHA-256 hex hash matching Postgres digest(text, sha256)', () => {
    // Known vector: sha256("abc")
    expect(hashInviteToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    const { token, hash } = newInviteToken()
    expect(hash).toBe(hashInviteToken(token))
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('reject malformed tokens before any lookup', () => {
    for (const bad of ['', 'short', 'x'.repeat(44), `${'a'.repeat(42)}/`, `${'a'.repeat(42)}=`]) {
      expect(isInviteTokenShape(bad)).toBe(false)
    }
  })
})
