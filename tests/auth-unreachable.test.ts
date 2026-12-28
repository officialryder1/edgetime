import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getUser = vi.fn()
const throwOnError = vi.fn(async () => ({ data: null }))
vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
}))
vi.mock('@/lib/supabase/server', () => {
  const query = { select: () => query, eq: () => query, maybeSingle: () => query, throwOnError }
  return { createClient: async () => ({ auth: { getUser }, from: () => query }) }
})
const { getViewer, requireViewer } = await import('@/lib/auth/session')

const none = (error: Error) => ({ data: { user: null }, error })
const signedIn = { data: { user: { id: 'u1' } }, error: null }
const noAnswer = none(new AuthRetryableFetchError('fetch failed', 0))

describe('who is signed in', () => {
  beforeEach(() => getUser.mockReset())

  it('tries once more when the sign-in service does not answer', async () => {
    getUser.mockResolvedValueOnce(noAnswer).mockResolvedValueOnce(signedIn)
    expect((await getViewer()).user?.id).toBe('u1')
  })
  it('never reads a database that does not answer as "not EdgeTime staff"', async () => {
    getUser.mockResolvedValue(signedIn)
    throwOnError.mockRejectedValueOnce(new Error('no answer'))
    await expect(getViewer()).rejects.toThrow('no answer')
  })
  it('never calls no answer "signed out"', async () => {
    for (const error of [new AuthRetryableFetchError('bad gateway', 502), new AuthApiError('slow down', 429, 'over_request_rate_limit')]) {
      getUser.mockResolvedValue(none(error))
      await expect(requireViewer('/competitions')).rejects.toThrow('auth_unreachable')
    }
  })
  it('sends an ended session to sign-in', async () => {
    for (const error of [new AuthSessionMissingError(), new AuthApiError('user not found', 403, 'user_not_found')]) {
      getUser.mockReset().mockResolvedValue(none(error))
      await expect(requireViewer('/competitions')).rejects.toThrow('redirect /sign-in?notice=session-ended&next=%2Fcompetitions')
      expect(getUser).toHaveBeenCalledTimes(1)
    }
  })
})
