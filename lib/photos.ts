// Profile pictures: one JPEG per account in the private bucket profile-photos, named by the account's id. The bucket's
// rules decide who gets one: the owner, organizers of meets they asked to enter, and platform admins.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export const PHOTO_BUCKET = 'profile-photos'
const LINK_SECONDS = 60 * 60

/** Links that work for an hour, by account id; accounts with no picture, or one this viewer may not see, are left out. */
export async function photoUrls(supabase: SupabaseClient<Database>, userIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds)]
  if (ids.length === 0) return new Map()
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(ids, LINK_SECONDS)
  return new Map((data ?? []).flatMap((f) => (f.path && f.signedUrl && !f.error ? [[f.path, f.signedUrl] as const] : [])))
}

/** Pictures of an organization's athletes who have their own account, by athlete id. Everyone else gets initials. */
export async function athletePhotos(supabase: SupabaseClient<Database>, organizationId: string): Promise<Map<string, string>> {
  const { data } = await supabase.from('athletes').select('id, user_id').eq('organization_id', organizationId).not('user_id', 'is', null)
  const linked = (data ?? []).flatMap((a) => (a.user_id ? [{ id: a.id, userId: a.user_id }] : []))
  const urls = await photoUrls(supabase, linked.map((a) => a.userId))
  return new Map(linked.flatMap((a) => (urls.has(a.userId) ? [[a.id, urls.get(a.userId)!] as const] : [])))
}
