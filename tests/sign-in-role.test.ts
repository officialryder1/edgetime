import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE } from '@/lib/auth/form-state'

// Signing in on the console: only a clear "no role" turns someone away, never a database that did not answer.
const signOut = vi.fn()
let roles: { count: number | null; error: unknown }
vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
}))
vi.mock('@/lib/site-origin', () => ({ onConsoleHost: async () => true, landingPath: async (organizer: boolean) => (organizer ? '/competitions' : '/feed'), siteOrigin: async () => 'http://localhost' }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { signInWithPassword: async () => ({ data: { user: { id: 'u1' } }, error: null }), signOut },
    from: () => ({ select: () => ({ eq: async () => roles }) }),
  }),
}))
const { signIn } = await import('@/app/(auth)/actions')

const form = new FormData()
form.set('email', 'zz@example.test')
form.set('password', 'made up for this test')

describe('signing in on the console', () => {
  beforeEach(() => signOut.mockReset())

  it('lets an organizer in', async () => {
    roles = { count: 2, error: null }
    await expect(signIn(IDLE, form)).rejects.toThrow('redirect /competitions')
  })
  it('turns away someone without a role', async () => {
    roles = { count: 0, error: null }
    expect((await signIn(IDLE, form)).message).toContain('linked to an organizer')
    expect(signOut).toHaveBeenCalledOnce()
  })
  it('keeps them signed in when the role check gets no answer', async () => {
    for (const answer of [{ count: null, error: { message: 'timeout' } }, { count: null, error: null }]) {
      roles = answer
      await expect(signIn(IDLE, form)).rejects.toThrow('redirect /competitions')
    }
    expect(signOut).not.toHaveBeenCalled()
  })
})
