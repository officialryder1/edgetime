import 'server-only'
import { cache } from 'react'
import { competitionWithPosts, sharedCompetition } from '@/lib/public-cache'
import { createPublicClient } from '@/lib/supabase/public'
import { createClient } from '@/lib/supabase/server'
import { UUID } from '@/lib/auth/validation'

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
