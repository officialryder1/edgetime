// Session refresh for proxy.ts: keeps the Supabase auth cookies fresh on every request and
// returns the verified user id (or null), whether Auth could not be asked, and whether the person was just signed out for being away. Authorization itself is enforced by RLS and by each
// page / server action; the proxy only redirects signed-out visitors away from private pages.
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { AWAY_SECONDS, HERE, isAway } from '@/lib/auth/away'
import { authUnreachable } from '@/lib/auth/unreachable'
import { publicEnv } from '@/lib/env'
import { authCookieOptions, sessionCookieDomain } from '@/lib/hosts'
import type { Database } from '@/lib/supabase/database.types'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  // Fail safe: if the deployment is missing its Supabase settings, public pages must still load.
  // Private pages then redirect to sign-in, and auth pages report the problem when used.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    console.error('Supabase environment variables are missing; sessions are disabled.')
    return { response, userId: null, unreachable: false, away: false }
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

  if (userId && isAway(request.cookies.has(HERE), data!.claims)) {
    // This device only. If Auth does not answer, the cookie stays gone, so the next request tries again.
    await supabase.auth.signOut({ scope: 'local' })
    return { response, userId: null, unreachable: false, away: true }
  }
  if (userId && !request.cookies.has(HERE)) {
    const domain = sessionCookieDomain()
    response.cookies.set(HERE, domain ?? '-', {
      path: '/',
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
      maxAge: AWAY_SECONDS,
      ...(domain && { domain }),
    })
  }

  return { response, userId, unreachable: authUnreachable(error), away: false }
}
