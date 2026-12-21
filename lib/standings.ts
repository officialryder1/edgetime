import 'server-only'
import { buildStandings, type ScoringRow } from '@/lib/scoring'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** The medal table of a competition from its official finals; works for the public on published meets and for staff on drafts. */
export async function loadStandings(supabase: Client, competitionId: string) {
  const { data } = await supabase.rpc('competition_scoring', { p_competition: competitionId })
  return buildStandings((data ?? []) as ScoringRow[])
}
