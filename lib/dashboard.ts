import 'server-only'
import { consoleUrl } from '@/lib/hosts'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Where "Dashboard" in the public header takes a signed-in person: organizers (anyone with a role, or EdgeTime staff)
 * to the console's competitions, athletes and coaches to their feed. Null when nobody is signed in.
 */
export async function dashboardHref(supabase: Client): Promise<string | null> {
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return null
  const { count } = await supabase.from('role_assignments').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  if (!count) return '/feed'
  const at = consoleUrl()
  return at ? new URL('/competitions', at).toString() : '/competitions'
}
