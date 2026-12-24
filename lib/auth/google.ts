import 'server-only'
import { publicEnv } from '@/lib/env'

/** Whether Google sign-in is switched on in Supabase, so the button never leads to an error page. */
export async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${publicEnv.supabaseUrl()}/auth/v1/settings`, {
      headers: { apikey: publicEnv.supabasePublishableKey() },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    })
    return res.ok && (await res.json()).external?.google === true
  } catch {
    return false
  }
}
