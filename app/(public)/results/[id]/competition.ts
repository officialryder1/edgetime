import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The competition, if this visitor may see it: published by a verified organization, or a draft of their own. Shared by the layout and every tab. */
export const loadPublicCompetition = cache(async (id: string) => {
  if (!UUID.test(id)) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('competitions')
    .select(
      'id, name, status, starts_at, ends_at, entries_close_at, timezone, venue_name, city, region, country_code, banner_path, scoring_points, published_at, about, contact_email, contact_phone, stream_url, sponsor_name, sponsor_url, sponsor_logo_path, sponsor_about, sponsor_email, sponsor_phone, sponsor_facebook, sponsor_x, sponsor_instagram, sponsor_linkedin, hide_scratched, age_counted, age_date, organizations(name)',
    )
    .eq('id', id)
    .maybeSingle()
  return data ? { supabase, competition: data } : null
})

/** Registration is open until the deadline, or the start when there is none. */
export function registrationWindow(c: { status: string; entries_close_at: string | null; starts_at: string }, now = new Date()) {
  const closesAt = c.entries_close_at ?? c.starts_at
  return { closesAt, open: c.status === 'published' && now < new Date(closesAt) }
}

