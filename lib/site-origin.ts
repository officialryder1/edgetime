import 'server-only'
import { headers } from 'next/headers'
import { ATHLETE_HOME, CONSOLE_HOME, consoleUrl, publicSiteUrl } from '@/lib/hosts'

async function requestOrigin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

/** True when this request came in on the console's own address. */
export async function onConsoleHost(): Promise<boolean> {
  const c = consoleUrl()
  if (!c) return false
  return new URL(await requestOrigin()).host === c.host
}

/**
 * Where links in emails point: the address the person is using (console or public site), so a sign-up on the public
 * site is confirmed there and an organizer's password reset comes back to the console.
 */
export async function siteOrigin(): Promise<string> {
  const here = await requestOrigin()
  const known = [consoleUrl(), publicSiteUrl()].filter((u): u is URL => u !== null)
  if (known.some((u) => u.origin === here)) return here
  if (known.length) return known[0]!.origin
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  return here
}

/**
 * Where someone lands after signing in. With two addresses the address decides (the console only lets organizers
 * in); on a single address, organizers go to the console and everyone else to the athlete feed.
 */
export async function landingPath(isOrganizer: boolean): Promise<string> {
  if (consoleUrl()) return (await onConsoleHost()) ? CONSOLE_HOME : ATHLETE_HOME
  return isOrganizer ? CONSOLE_HOME : ATHLETE_HOME
}
