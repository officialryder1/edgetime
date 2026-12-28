// Who is signed in, for Server Components and Server Actions. Pages still rely on RLS for
// what data a user may see; these helpers only decide which pages and controls to show.
import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { authUnreachable } from '@/lib/auth/unreachable'
import { createClient } from '@/lib/supabase/server'

/** Cached per request, so the app layout and the page share one lookup. Throws (app/error.tsx) when Auth or the database does not answer. */
export const getViewer = cache(async () => {
  const supabase = await createClient()
  let { data, error } = await supabase.auth.getUser()
  if (authUnreachable(error)) ({ data, error } = await supabase.auth.getUser())
  if (authUnreachable(error)) throw new Error('auth_unreachable')
  const user = data.user
  if (!user) return { supabase, user: null, isPlatformAdmin: false } as const

  const { data: adminRow } = await supabase
    .from('role_assignments')
    .select('id')
    .eq('user_id', user.id)
    .eq('role', 'platform_admin')
    .maybeSingle()
    .throwOnError()

  return { supabase, user, isPlatformAdmin: Boolean(adminRow) } as const
})

/** For signed-in pages: sends visitors to sign-in, then back to `path`. */
export async function requireViewer(path: string) {
  const viewer = await getViewer()
  if (!viewer.user) redirect(`/sign-in?notice=session-ended&next=${encodeURIComponent(path)}`)
  return viewer as typeof viewer & { user: NonNullable<typeof viewer.user> }
}

/** For platform-admin pages: anyone else gets a plain 404, so the page's existence is not advertised. */
export async function requirePlatformAdmin(path: string) {
  const viewer = await requireViewer(path)
  if (!viewer.isPlatformAdmin) notFound()
  return viewer
}

/** Any role at all (organization admin, competition manager, official, EdgeTime staff) makes an organizer. Null when the database did not answer: that says nothing about them. */
export async function hasOrganizerRole(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { count, error } = await supabase.from('role_assignments').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  return error || count === null ? null : count > 0
}
