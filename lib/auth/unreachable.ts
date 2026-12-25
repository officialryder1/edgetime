import { isAuthRetryableFetchError } from '@supabase/supabase-js'

/** True when Supabase Auth did not answer (network, timeout, 5xx, too many requests): that says nothing about being signed in or out. */
export function authUnreachable(error: unknown): boolean {
  const { name, status } = (error ?? {}) as { name?: string; status?: number }
  return isAuthRetryableFetchError(error) || name === 'AuthUnknownError' || status === 429
}
