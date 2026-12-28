// Competitions for the home page: those happening now, the next ones coming up and the last ones finished. Public data only.
import 'server-only'
import { overlapsDays } from '@/lib/fixture-dates'
import type { MeetFilters } from '@/lib/meet-filters'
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

/** A PostgREST filter for a typed search over name, other names, venue and city, or null when nothing searchable was typed. */
export function searchFilter(q: string): string | null {
  // Letters, digits and the punctuation names use; the rest (%, _, quotes, commas, brackets) has a meaning in the filter.
  const words = q.replace(/[^\p{L}\p{M}\p{N}\s'’&.-]/gu, ' ').trim().replace(/\s+/g, ' ')
  return words ? ['name', 'search_names', 'venue_name', 'city'].map((c) => `${c}.ilike."%${words}%"`).join(',') : null
}

/** Published competitions of verified organizations (the anon rules decide): on now, coming up, and the ones that finished last. */
export async function loadFixtures(now: Date, { limit = 10, pastLimit = 5 }: { limit?: number; pastLimit?: number } = {}) {
  const supabase = createPublicClient()
  const at = now.toISOString()
  const meets = () => supabase.from('competitions').select(COLUMNS).in('status', ['published', 'cancelled']).throwOnError()
  const [{ data: onNow }, { data: upcoming }, { data: past }] = await Promise.all([
    meets().lte('starts_at', at).gte('ends_at', at).order('starts_at').limit(limit),
    meets().gt('starts_at', at).order('starts_at').limit(limit),
    meets().lt('ends_at', at).order('ends_at', { ascending: false }).limit(pastLimit),
  ])
  return { onNow: (onNow ?? []).map(toFixture), upcoming: (upcoming ?? []).map(toFixture), past: (past ?? []).map(toFixture) }
}

/** The front page's meets, on now, next and last finished, without cancelled ones. More than it shows, so a meet that finishes makes room. */
export async function loadHomeMeets(now: Date): Promise<Fixture[]> {
  const { onNow, upcoming, past } = await loadFixtures(now, { limit: 20, pastLimit: 12 })
  return [...onNow, ...upcoming, ...past].filter((f) => f.status !== 'cancelled')
}

// shortcut: a list stops at 100 meets and asks for a narrower filter, add pages when lists get that long.
export const MEETS_MAX = 100

/** Public competitions that pass the filters. "Recent" is on now, then the next ones, then finished ones, latest first. */
export async function findMeets(f: MeetFilters, now: Date): Promise<{ meets: Fixture[]; more: boolean }> {
  const words = f.q ? searchFilter(f.q) : null
  if (f.q && !words) return { meets: [], more: false }
  const supabase = createPublicClient()
  const at = now.toISOString()
  // Days are the venue's own, up to 14 hours from UTC: ask a day wide, then compare exactly below.
  const nearby = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86_400_000).toISOString()
  const query = () => {
    let all = supabase.from('competitions').select(COLUMNS).in('status', f.entries ? ['published'] : ['published', 'cancelled'])
    if (words) all = all.or(words)
    if (f.country) all = all.eq('country_code', f.country)
    if (f.from) all = all.gte('ends_at', nearby(f.from, -1))
    if (f.to) all = all.lt('starts_at', nearby(f.to, 2))
    // The same rule as registrationWindow: switched on, and until the deadline, or the start when there is none.
    if (f.entries) all = all.eq('registration_open', true).or(`entries_close_at.gt."${at}",and(entries_close_at.is.null,starts_at.gt."${at}")`)
    return all.limit(MEETS_MAX + 1)
  }
  const answers = await Promise.all(
    f.sort === 'recent'
      ? [query().gte('ends_at', at).order('starts_at'), query().lt('ends_at', at).order('ends_at', { ascending: false })]
      : [query().order('starts_at', { ascending: f.sort === 'oldest' })],
  )
  const failed = answers.find((a) => a.error)
  if (failed) throw new Error(`Could not load competitions: ${failed.error?.message}`)
  const meets = answers.flatMap((a) => (a.data ?? []).map(toFixture)).filter((m) => overlapsDays(m, f.from, f.to))
  return { meets: meets.slice(0, MEETS_MAX), more: meets.length > MEETS_MAX }
}
