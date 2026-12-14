// Browser Supabase client. Uses only the publishable key; all data access is enforced by Row Level Security.
import { createBrowserClient } from '@supabase/ssr'
import { publicEnv } from '@/lib/env'

export function createClient() {
  return createBrowserClient(publicEnv.supabaseUrl(), publicEnv.supabasePublishableKey())
}
