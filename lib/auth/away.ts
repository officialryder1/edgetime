/** People who do nothing for this long are signed out, on every device and in every role. */
export const AWAY_SECONDS = 60 * 60

/**
 * Cookie that the browser drops AWAY_SECONDS after the last tap, key or mouse move: present means "here". Its lifetime
 * is counted by the browser, so a device with a wrong clock is not signed out early. Its value is the domain it was set
 * for ('-' for this host only), which the page needs to renew the same cookie.
 */
export const HERE = 'et_here'

/** Away: the cookie is gone, and not because this person has only just signed in. Times are in seconds. */
export function isAway(here: boolean, claims: { iat?: number; amr?: unknown }, now = Date.now() / 1000): boolean {
  if (here) return false
  const signIns = (Array.isArray(claims.amr) ? claims.amr : []).map((m) => Number(m?.timestamp)).filter(Number.isFinite)
  // iat moves with every token refresh, so it only stands in when the token does not say when they signed in.
  const signedInAt = signIns.length ? Math.max(...signIns) : (claims.iat ?? 0)
  return now - signedInAt >= AWAY_SECONDS
}
