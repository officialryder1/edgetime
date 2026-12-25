import { NextResponse, type NextRequest } from 'next/server'
import { ATHLETE_HOME, CONSOLE_HOME, REMEMBERED_COMPETITION, consoleUrl, isConsolePath, isSharedPath, publicSiteUrl } from '@/lib/hosts'
import { PATH_HEADER } from '@/lib/auth/validation'
import { updateSession } from '@/lib/supabase/proxy'

// Pages that need a signed-in user. Pages still check the user themselves; this only saves a round trip.
const PRIVATE_PREFIXES = ['/account', '/admin', '/organizations', '/competitions', '/feed', '/profile', '/onboarding', '/register', '/my-athletes', '/help']
// Pages a signed-in user has no reason to see.
const GUEST_ONLY = ['/sign-in', '/sign-up']

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // With the console on its own address, every path is served from the address it belongs to.
  const consoleAt = consoleUrl()
  const onConsole = consoleAt !== null && requestHost(request) === consoleAt.host
  if (consoleAt && !pathname.startsWith('/api/')) {
    if (!onConsole && isConsolePath(pathname)) {
      return goTo(new URL(pathname + search, consoleAt.origin))
    }
    if (onConsole && pathname === '/') {
      return goTo(new URL(CONSOLE_HOME, consoleAt.origin))
    }
    const site = publicSiteUrl()
    if (onConsole && site && !isConsolePath(pathname) && !isSharedPath(pathname)) {
      return goTo(new URL(pathname + search, site.origin))
    }
  }

  // Layouts cannot see the address; the athlete layout uses this to send onboarding back to it.
  request.headers.set(PATH_HEADER, pathname + search)
  const { response, userId, unreachable } = await updateSession(request)
  // Remember the competition last opened, so the console keeps its sections at hand on every page.
  const opened = /^\/competitions\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i.exec(pathname)
  if (opened && userId && request.cookies.get(REMEMBERED_COMPETITION)?.value !== opened[1]) {
    response.cookies.set(REMEMBERED_COMPETITION, opened[1]!.toLowerCase(), {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
      maxAge: 60 * 60 * 24 * 180,
    })
  }
  // The console is a tool for organizers, not something to find through a search engine.
  if (onConsole) response.headers.set('X-Robots-Tag', 'noindex, nofollow')

  // When Auth did not answer, the page decides: it asks again, and offers to try again rather than sign in.
  if (!userId && !unreachable && PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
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
    url.pathname = onConsole ? CONSOLE_HOME : ATHLETE_HOME
    url.search = ''
    return withCookies(NextResponse.redirect(url), response)
  }

  return response
}

// A plain redirect to another address. NextResponse.redirect rewrites localhost URLs to the current host, which
// would break the local stand-in for the two addresses.
function goTo(url: URL) {
  return new NextResponse(null, { status: 307, headers: { Location: url.toString() } })
}

// Hostinger's proxy passes the address the visitor used in x-forwarded-host.
function requestHost(request: NextRequest) {
  return (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(',')[0]!.trim()
}

// Carry refreshed auth cookies over to a redirect, so the session is not lost.
function withCookies(target: NextResponse, source: NextResponse) {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie))
  return target
}

export const config = {
  matcher: [
    // Everything except static files, images, the favicon/brand assets, the app manifest (each address serves its own) and sw.js.
    '/((?!_next/static|_next/image|manifest.webmanifest|sw.js|icon.png|brand/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)',
  ],
}
