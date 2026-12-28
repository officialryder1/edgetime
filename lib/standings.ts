import 'server-only'
import { buildStandings, type ScoringRow } from '@/lib/scoring'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** The medal table and athlete points (`points`: per place) of a competition from its official finals; works for the public on published meets and for staff on drafts. */
export async function loadStandings(supabase: Client, competitionId: string, points: readonly number[]) {
  const { data } = await supabase.rpc('competition_scoring', { p_competition: competitionId }).throwOnError()
  return buildStandings((data ?? []) as ScoringRow[], points)
}
