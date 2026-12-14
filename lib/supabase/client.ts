// Browser Supabase client. Uses only the public anon key; all data access is enforced by Row Level Security.
import { createBrowserClient } from '@supabase/ssr'
import { publicEnv } from '@/lib/env'

export function createClient() {
  return createBrowserClient(publicEnv.supabaseUrl(), publicEnv.supabaseAnonKey())
}
