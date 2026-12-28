import 'server-only'
import { allRows } from '@/lib/all-rows'
import type { createClient } from '@/lib/supabase/server'

/** Every bib number of a competition, by athlete id. */
export async function loadBibs(supabase: Awaited<ReturnType<typeof createClient>>, competitionId: string): Promise<Map<string, number>> {
  const rows = await allRows((from, to) => supabase.from('bibs').select('athlete_id, number').eq('competition_id', competitionId).order('athlete_id').range(from, to))
  return new Map(rows.map((b) => [b.athlete_id, b.number]))
}
