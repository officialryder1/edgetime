// Two addresses, one app: the organizer console (admin.edgetime.ng) and the public site (edgetime.ng), where
// athletes and coaches have their accounts. Both are off until CONSOLE_ORIGIN is set; then the proxy sends each path
// to the address it belongs to. One session covers both (the auth cookie is set for the parent domain); the console
// itself only lets in accounts with a part in running competitions.

/** Paths only the console serves. */
export const CONSOLE_PREFIXES = ['/account', '/admin', '/organizations', '/competitions', '/invite', '/help']
/** Paths both addresses serve: signing in, password resets and the email-link landing point. */
export const SHARED_PREFIXES = ['/sign-in', '/forgot-password', '/reset-password', '/auth']
/** Pages that need a signed-in user. Pages still check the user themselves; the proxy only saves a round trip. */
const PRIVATE_PREFIXES = ['/account', '/admin', '/organizations', '/competitions', '/feed', '/profile', '/onboarding', '/register', '/my-athletes', '/help']

const under = (pathname: string, prefixes: string[]) => prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
export const isConsolePath = (pathname: string) => under(pathname, CONSOLE_PREFIXES)
export const isSharedPath = (pathname: string) => under(pathname, SHARED_PREFIXES)
export const isPrivatePath = (pathname: string) => under(pathname, PRIVATE_PREFIXES)

/** Where people land after signing in: the console's Browse page, or the athlete feed on the public site. */
export const CONSOLE_HOME = '/competitions'
export const ATHLETE_HOME = '/feed'

function origin(value: string | undefined): URL | null {
  if (!value) return null
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** The console's origin, e.g. https://admin.edgetime.ng, or null while it runs on the main address. */
export const consoleUrl = () => origin(process.env.CONSOLE_ORIGIN)
/** The public site's origin, e.g. https://edgetime.ng. */
export const publicSiteUrl = () => origin(process.env.PUBLIC_SITE_ORIGIN)

/** A public-site page, on the public site's address when the console has its own. */
export function publicHref(path: string) {
  const site = publicSiteUrl()
  return site ? new URL(path, site).toString() : path
}

/**
 * The domain the auth cookie is set for, so one sign-in works on both addresses: the public site's host when the
 * console is a subdomain of it (admin.edgetime.ng under edgetime.ng). Null keeps the cookie on one host.
 */
export function sessionCookieDomain(): string | null {
  const c = consoleUrl()
  const p = publicSiteUrl()
  if (!c || !p || p.hostname === 'localhost') return null
  return c.hostname.endsWith(`.${p.hostname}`) ? p.hostname : null
}

/**
 * Auth cookie settings. With two addresses the cookie is set for the parent domain under its own name, so the
 * host-only cookies from before are simply ignored (people sign in once more) instead of clashing with it.
 */
export function authCookieOptions() {
  const domain = sessionCookieDomain()
  return domain ? { name: 'sb-edgetime-auth-token', domain } : undefined
}

/** Cookie holding the id of the competition last opened in the console. */
export const REMEMBERED_COMPETITION = 'et_competition'
/** Cookie set to 1 when an organizer shrinks the console sidebar to its icons on desktop. */
export const SIDEBAR_COLLAPSED = 'et_sidebar_collapsed'
/** Cookie holding the organizer's place in the beginner guide. */
export const GUIDE = 'et_guide'
