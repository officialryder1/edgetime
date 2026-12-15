import 'server-only'
import { headers } from 'next/headers'

/**
 * Where links in emails and shared invites point: the console when it has its own address (sign-in, invites and
 * password resets all happen there), otherwise this site.
 */
export async function siteOrigin(): Promise<string> {
  if (process.env.CONSOLE_ORIGIN) return process.env.CONSOLE_ORIGIN.replace(/\/$/, '')
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  const h = await headers()
  const origin = h.get('origin')
  if (origin) return origin
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}
