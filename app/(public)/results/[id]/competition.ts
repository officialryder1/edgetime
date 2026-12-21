import 'server-only'
import { cache } from 'react'
import { competitionWithPosts, sharedCompetition } from '@/lib/public-cache'
import { createPublicClient } from '@/lib/supabase/public'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The competition, if this visitor may see it: published by a verified organization (shared between visitors for a
 * few seconds, see lib/public-cache.ts), or a draft of their own (read with their session, never shared). `shared`
 * says which; shared pages read the rest of their data the public way too. Shared by the layout and every tab.
 */
export const loadPublicCompetition = cache(async (id: string) => {
  if (!UUID.test(id)) return null
  const published = await sharedCompetition(id)
  if (published) return { supabase: createPublicClient(), ...published, shared: true as const }
  const supabase = await createClient()
  const own = await competitionWithPosts(supabase, id)
  return own ? { supabase, ...own, shared: false as const } : null
})

/** Registration is open until the deadline, or the start when there is none. */
export function registrationWindow(c: { status: string; entries_close_at: string | null; starts_at: string }, now = new Date()) {
  const closesAt = c.entries_close_at ?? c.starts_at
  return { closesAt, open: c.status === 'published' && now < new Date(closesAt) }
}

