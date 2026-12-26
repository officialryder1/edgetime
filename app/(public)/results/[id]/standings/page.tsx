import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { StandingsView } from '@/components/results/standings'
import { LiveRefresh } from '@/components/ui/live-refresh'
import { sharedStandings } from '@/lib/public-cache'
import { loadStandings } from '@/lib/standings'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/standings'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: standings — EdgeTime` : 'Standings — EdgeTime' }
}

/** The medal table and athlete points from the official finals; only for meets that show one. */
export default async function PublicStandingsPage({ params, searchParams }: PageProps<'/results/[id]/standings'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const loaded = await loadPublicCompetition(id)
  if (!loaded || !(loaded.competition.medal_table || loaded.competition.athlete_points)) notFound()
  const { supabase, competition: c } = loaded

  const points = c.athlete_points ? c.scoring_points : []
  const standings = loaded.shared ? await sharedStandings(c.id, points) : await loadStandings(supabase, c.id, points)
  const renderedAt = new Date().toISOString()
  // Same window as the Results tab: from the morning of the first day to the evening of the last.
  const now = new Date(renderedAt).getTime()
  const during = now >= new Date(c.starts_at).getTime() - 12 * 3600_000 && now <= new Date(c.ends_at).getTime() + 12 * 3600_000

  return (
    <div className="mt-8">
      {during && <LiveRefresh renderedAt={renderedAt} timeZone={c.timezone} />}
      <StandingsView medals={c.medal_table} standings={standings} table={typeof query.table === 'string' ? query.table : undefined} basePath={`/results/${c.id}/standings`} />
    </div>
  )
}
