import 'server-only'
import { buildStandings, type ScoringRow } from '@/lib/scoring'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** Everyone in an official final, with their mark and the team they win for. */
export async function loadScoring(supabase: Client, competitionId: string) {
  const { data } = await supabase.rpc('competition_scoring', { p_competition: competitionId }).throwOnError()
  return (data ?? []) as ScoringRow[]
}

/** The medal table and athlete points (`points`: per place) of a competition from its official finals; works for the public on published meets and for staff on drafts. */
export async function loadStandings(supabase: Client, competitionId: string, points: readonly number[]) {
  return buildStandings(await loadScoring(supabase, competitionId), points)
}
