// Server Supabase client (Server Components, Route Handlers, Server Actions).
// NOTE: only usable once the app runs as a Node server (remove `output: 'export'`). See PROJECT.md §6.
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // called from a Server Component; middleware refreshes the session instead
          }
        },
      },
    },
  )
}
