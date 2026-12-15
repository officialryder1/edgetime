// Supabase client for public pages that do not depend on who is signed in. It sends no cookies, so such pages can
// be cached and shared between visitors; the database still applies its public (anon) rules.
import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { publicEnv } from '@/lib/env'
import type { Database } from '@/lib/supabase/database.types'

export function createPublicClient() {
  return createClient<Database>(publicEnv.supabaseUrl(), publicEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
