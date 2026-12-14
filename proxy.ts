import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

// Pages that need a signed-in user. Pages still check the user themselves; this only saves a round trip.
const PRIVATE_PREFIXES = ['/account', '/admin', '/organizations', '/competitions']
// Pages a signed-in user has no reason to see.
const GUEST_ONLY = ['/sign-in', '/sign-up']

export async function proxy(request: NextRequest) {
  const { response, userId } = await updateSession(request)
  const { pathname, search } = request.nextUrl

  if (!userId && PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone()
    url.pathname = '/sign-in'
    url.search = `?next=${encodeURIComponent(pathname + search)}`
    return withCookies(NextResponse.redirect(url), response)
  }

  // A cookie can still look valid after the account was deleted or the session revoked; pages
  // then send the visitor to /sign-in?notice=session-ended.
  const sessionEnded = request.nextUrl.searchParams.get('notice') === 'session-ended'
  if (sessionEnded && pathname === '/sign-in') {
    // The token still verifies locally but the server rejected it: drop it so the next request
    // is treated as signed out instead of bouncing back here.
    request.cookies
      .getAll()
      .filter((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token'))
      .forEach((c) => response.cookies.delete(c.name))
    return response
  }
  if (userId && GUEST_ONLY.includes(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/account'
    url.search = ''
    return withCookies(NextResponse.redirect(url), response)
  }

  return response
}

// Carry refreshed auth cookies over to a redirect, so the session is not lost.
function withCookies(target: NextResponse, source: NextResponse) {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie))
  return target
}

export const config = {
  matcher: [
    // Everything except static files, images and the favicon/brand assets.
    '/((?!_next/static|_next/image|icon.png|brand/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)',
  ],
}
