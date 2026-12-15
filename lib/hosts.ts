// Two addresses, one app: the organizer console (admin.edgetime.ng) and the public site (edgetime.ng).
// Both are off until CONSOLE_ORIGIN is set; then the proxy sends each path to the address it belongs to.
// Sessions are per address (cookies are host-only), so signing in happens on the console.

/** Paths that belong to the console: everything signed-in, plus signing in itself. */
export const CONSOLE_PREFIXES = [
  '/account',
  '/admin',
  '/organizations',
  '/competitions',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/invite',
  '/auth',
]

export const isConsolePath = (pathname: string) => CONSOLE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))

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

/** The public results list, on the public site's address when the console has its own. */
export function resultsHref() {
  const site = publicSiteUrl()
  return site ? new URL('/results', site).toString() : '/results'
}

/** Cookie holding the id of the competition last opened in the console. */
export const REMEMBERED_COMPETITION = 'et_competition'
