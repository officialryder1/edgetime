// Session refresh for proxy.ts: keeps the Supabase auth cookies fresh on every request and
// returns the verified user id (or null), and whether Auth could not be asked. Authorization itself is enforced by RLS and by each
// page / server action; the proxy only redirects signed-out visitors away from private pages.
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { authUnreachable } from '@/lib/auth/unreachable'
import { publicEnv } from '@/lib/env'
import { authCookieOptions } from '@/lib/hosts'
import type { Database } from '@/lib/supabase/database.types'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  // Fail safe: if the deployment is missing its Supabase settings, public pages must still load.
  // Private pages then redirect to sign-in, and auth pages report the problem when used.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    console.error('Supabase environment variables are missing; sessions are disabled.')
    return { response, userId: null, unreachable: false }
  }

  const supabase = createServerClient<Database>(publicEnv.supabaseUrl(), publicEnv.supabasePublishableKey(), {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  // Do not run code between createServerClient and getClaims: it refreshes the session.
  const { data, error } = await supabase.auth.getClaims()
  const userId = typeof data?.claims?.sub === 'string' ? data.claims.sub : null

  return { response, userId, unreachable: authUnreachable(error) }
}
