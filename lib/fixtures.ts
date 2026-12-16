// Competitions for the home page: those happening now, the next ones coming up and the last ones finished. Public data only.
import 'server-only'
import { createPublicClient } from '@/lib/supabase/public'

export type Fixture = {
  id: string
  name: string
  status: 'published' | 'cancelled'
  startsAt: string
  endsAt: string
  timeZone: string
  place: string
  organization: string | null
  countryCode: string
  bannerPath: string | null
}

const COLUMNS = 'id, name, status, starts_at, ends_at, timezone, venue_name, city, country_code, banner_path, organizations(name)'

type Row = {
  id: string
  name: string
  status: string
  starts_at: string
  ends_at: string
  timezone: string
  venue_name: string | null
  city: string | null
  country_code: string
  banner_path: string | null
  organizations: { name: string } | null
}

function toFixture(r: Row): Fixture {
  return {
    id: r.id,
    name: r.name,
    status: r.status === 'cancelled' ? 'cancelled' : 'published',
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    timeZone: r.timezone,
    place: [r.venue_name, r.city].filter(Boolean).join(', '),
    organization: r.organizations?.name ?? null,
    countryCode: r.country_code,
    bannerPath: r.banner_path,
  }
}

/** Published competitions of verified organizations (the anon rules decide): on now, coming up, and the three that finished last. */
export async function loadFixtures(now: Date, upcomingLimit = 6) {
  const supabase = createPublicClient()
  const at = now.toISOString()
  const [{ data: onNow }, { data: upcoming }, { data: past }] = await Promise.all([
    supabase.from('competitions').select(COLUMNS).eq('status', 'published').lte('starts_at', at).gte('ends_at', at).order('starts_at').limit(3),
    supabase.from('competitions').select(COLUMNS).in('status', ['published', 'cancelled']).gt('starts_at', at).order('starts_at').limit(upcomingLimit),
    supabase.from('competitions').select(COLUMNS).eq('status', 'published').lt('ends_at', at).order('ends_at', { ascending: false }).limit(3),
  ])
  return { onNow: (onNow ?? []).map(toFixture), upcoming: (upcoming ?? []).map(toFixture), past: (past ?? []).map(toFixture) }
}
