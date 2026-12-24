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
  countryCode: string
  bannerPath: string | null
}

const COLUMNS = 'id, name, status, starts_at, ends_at, timezone, venue_name, city, country_code, banner_path'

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
    countryCode: r.country_code,
    bannerPath: r.banner_path,
  }
}

/** A PostgREST filter for a typed search over name, venue and city, or null when nothing searchable was typed. */
export function searchFilter(q: string): string | null {
  // Letters, digits and the punctuation names use; the rest (%, _, quotes, commas, brackets) has a meaning in the filter.
  const words = q.replace(/[^\p{L}\p{M}\p{N}\s'’&.-]/gu, ' ').trim().replace(/\s+/g, ' ')
  return words ? ['name', 'venue_name', 'city'].map((c) => `${c}.ilike."%${words}%"`).join(',') : null
}

/** Published competitions of verified organizations (the anon rules decide): on now, coming up, and the ones that finished last. */
export async function loadFixtures(now: Date, { limit = 10, pastLimit = 5, q = '' }: { limit?: number; pastLimit?: number; q?: string } = {}) {
  const supabase = createPublicClient()
  const at = now.toISOString()
  const filter = q ? searchFilter(q) : null
  if (q && !filter) return { onNow: [], upcoming: [], past: [] }
  const meets = () => {
    const all = supabase.from('competitions').select(COLUMNS).in('status', ['published', 'cancelled'])
    return filter ? all.or(filter) : all
  }
  const [{ data: onNow }, { data: upcoming }, { data: past }] = await Promise.all([
    meets().lte('starts_at', at).gte('ends_at', at).order('starts_at').limit(limit),
    meets().gt('starts_at', at).order('starts_at').limit(limit),
    meets().lt('ends_at', at).order('ends_at', { ascending: false }).limit(pastLimit),
  ])
  return { onNow: (onNow ?? []).map(toFixture), upcoming: (upcoming ?? []).map(toFixture), past: (past ?? []).map(toFixture) }
}
