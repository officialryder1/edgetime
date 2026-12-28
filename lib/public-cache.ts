// Public meet data shared by every visitor for a few seconds. Live pages refresh every 30 seconds on every phone in
// the stadium; without this, each refresh ran its own ten or so queries. Only what a signed-out visitor may see is
// cached (the public client sends no cookies), and keys are ids from the database, never raw values from the address.
import 'server-only'
import { unstable_cache } from 'next/cache'
import { overallRows, type CombinedRow } from '@/lib/combined'
import { loadRounds } from '@/lib/rounds'
import { buildStandings, type ScoringRow } from '@/lib/scoring'
import { createPublicClient } from '@/lib/supabase/public'
import { allRows } from '@/lib/all-rows'

/** Seconds a visitor may see old data. Live pages refresh every 30, so results show up within 45 at worst. */
export const SHARED_SECONDS = 15

const COMPETITION_COLUMNS =
  'id, name, status, starts_at, ends_at, entries_close_at, registration_open, timezone, venue_name, street_address, postal_code, city, region, country_code, banner_path, scoring_points, medal_table, athlete_points, published_at, about, contact_email, contact_phone, stream_url, sponsor_name, sponsor_url, sponsor_logo_path, sponsor_about, sponsor_email, sponsor_phone, sponsor_facebook, sponsor_x, sponsor_instagram, sponsor_linkedin, hide_scratched, age_counted, age_date, organizations(name)'

/** Loads one competition and how many news posts it has, with whichever client the caller is allowed to use. */
export async function competitionWithPosts(supabase: ReturnType<typeof createPublicClient>, id: string) {
  const [{ data }, { count }] = await Promise.all([
    supabase.from('competitions').select(COMPETITION_COLUMNS).eq('id', id).maybeSingle(),
    supabase.from('competition_posts').select('id', { count: 'exact', head: true }).eq('competition_id', id),
  ])
  return data ? { competition: data, posts: count ?? 0 } : null
}

/** A published competition as the public sees it, or null (a draft, or not there). */
export const sharedCompetition = unstable_cache((id: string) => competitionWithPosts(createPublicClient(), id), ['public-competition-3'], {
  revalidate: SHARED_SECONDS,
})

/** Every round of a competition and its heats, and how far each has got (start list, live, official). */
export async function roundsData(supabase: ReturnType<typeof createPublicClient>, competitionId: string) {
  const [rounds, { data: progress }, heats] = await Promise.all([
    loadRounds(supabase, competitionId),
    supabase.rpc('public_round_progress', { p_competition: competitionId }),
    allRows((from, to) => supabase.rpc('public_heats', { p_competition: competitionId }).order('event_round_id').order('number').range(from, to)),
  ])
  return { rounds, progress: progress ?? [], heats }
}

export const sharedRounds = unstable_cache((competitionId: string) => roundsData(createPublicClient(), competitionId), ['public-rounds-7'], {
  revalidate: SHARED_SECONDS,
})

/** One round's heats, PB/SB, field attempts and records, as the public results page shows them. `overall` (lib/rounds.ts): the added-up points instead. */
export async function roundBoardData(supabase: ReturnType<typeof createPublicClient>, roundId: string, eventId: string, field: boolean, overall: boolean) {
  if (overall) {
    const { data } = await supabase.rpc('combined_results', { p_event: eventId })
    const combined: CombinedRow[] = data ?? []
    return { rows: overallRows(combined), combined, bests: [], attempts: [], records: [] }
  }
  const [rows, bests, attempts, { data: records }] = await Promise.all([
    allRows((from, to) => supabase.rpc('public_round_heats', { p_round: roundId }).order('heat_number').order('position').range(from, to)),
    allRows((from, to) => supabase.rpc('round_bests', { p_round: roundId }).order('entry_id').range(from, to)),
    field
      ? allRows((from, to) => supabase.rpc('public_field_attempts', { p_round: roundId }).order('heat_id').order('entry_id').order('attempt_no').order('height').range(from, to))
      : [],
    supabase.from('competition_records').select('kind, mark').eq('competition_event_id', eventId),
  ])
  return { rows, combined: [] as CombinedRow[], bests, attempts, records: records ?? [] }
}

export const sharedRoundBoard = unstable_cache(
  (roundId: string, eventId: string, field: boolean, overall: boolean) => roundBoardData(createPublicClient(), roundId, eventId, field, overall),
  ['public-round-board-5'],
  { revalidate: SHARED_SECONDS },
)

/** The medal table and athlete points of a published competition. */
export const sharedStandings = unstable_cache(
  async (competitionId: string, points: number[]) => {
    const rows = await allRows((from, to) =>
      createPublicClient().rpc('competition_scoring', { p_competition: competitionId }).order('round_id').order('entry_id').range(from, to),
    )
    return buildStandings(rows as ScoringRow[], points)
  },
  ['public-standings'],
  { revalidate: SHARED_SECONDS },
)
