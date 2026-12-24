import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setMedalTable, setScoreBy } from '@/app/(app)/competitions/scoring-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PointsForm } from '@/components/competitions/points-form'
import { StandingsView } from '@/components/results/standings'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { loadCompetition } from '@/lib/competition-access'
import { ordinal } from '@/lib/scoring'
import { loadStandings } from '@/lib/standings'

export const metadata: Metadata = { title: 'Scoring — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'medals-on': { tone: 'success', text: 'Standings on. The medal table and athlete points show on the public Standings tab.' },
  'medals-off': { tone: 'success', text: 'Standings off. The public Standings tab is hidden.' },
  'by-clubs': { tone: 'success', text: 'The medal table now counts athletes’ clubs.' },
  'by-teams': { tone: 'success', text: 'The medal table now counts the meet’s teams from the Teams tab.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

export default async function ScoringPage({ params, searchParams }: PageProps<'/competitions/[id]/scoring'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/scoring`)
  if (!isStaff) notFound()

  const { data: setting } = await supabase.from('competitions').select('scoring_points, score_by').eq('id', c.id).maybeSingle()
  const byTeams = setting?.score_by === 'teams'
  const points = setting?.scoring_points ?? []
  const scored = points.length > 0
  const standings = scored ? await loadStandings(supabase, c.id, points) : null
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined
  const table = typeof query.table === 'string' ? query.table : undefined

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="scoring" staff={isStaff} manage={canManage} />

      <section aria-labelledby="medal-table" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="medal-table" className="text-[22px] font-bold italic text-night">
            Standings
          </h2>
          <p className={scored ? 'text-[16px] font-semibold text-night' : 'text-[16px] text-muted-foreground'}>{scored ? 'On' : 'Off'}</p>
        </div>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
          A medal table for teams, and points for each athlete. Both count every official final.
        </p>
        {canManage ? (
          <form action={setMedalTable} className="mt-3">
            <input type="hidden" name="competition_id" value={c.id} />
            <input type="hidden" name="medals" value={scored ? 'off' : 'on'} />
            <Button type="submit" variant={scored ? 'outline' : 'default'}>
              {scored ? 'Turn standings off' : 'Turn standings on'}
            </Button>
          </form>
        ) : (
          <p className="mt-1 text-[15px] text-muted-foreground">A manager of this competition turns standings on or off.</p>
        )}
      </section>

      {scored && (
        <section aria-labelledby="who-scores" className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="who-scores" className="text-[22px] font-bold italic text-night">
              Who wins medals for
            </h2>
            <p className="text-[16px] text-night">{byTeams ? 'The meet’s teams' : 'Clubs'}</p>
          </div>
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
            {byTeams ? (
              <>
                Medals go to the teams on the{' '}
                <Link href={`/competitions/${c.id}/teams`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Teams tab
                </Link>
                . Athletes in no team count for nobody.
              </>
            ) : (
              'Medals go to each athlete’s club. Use the meet’s own teams instead when athletes compete for their state or school.'
            )}
          </p>
          {canManage && (
            <form action={setScoreBy} className="mt-3">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="score_by" value={byTeams ? 'clubs' : 'teams'} />
              <Button type="submit" variant="outline">
                {byTeams ? 'Count clubs instead' : 'Count the meet’s teams instead'}
              </Button>
            </form>
          )}
        </section>
      )}

      {scored && (
        <section aria-labelledby="athlete-points" className="mt-8">
          <h2 id="athlete-points" className="text-[22px] font-bold italic text-night">
            Athlete points
          </h2>
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
            An athlete gets points for their place in each final. Points from all their finals, on every day of the meet, are added up.
          </p>
          {canManage ? <PointsForm competitionId={c.id} points={points} /> : <p className="mt-2 text-[16px] text-night">{points.map((p, i) => `${ordinal(i + 1)} ${p}`).join(', ')}</p>}
        </section>
      )}

      <section aria-label="Standings" className="mt-10">
        {standings && standings.finals > 0 && (
          <p>
            <Link href={`/competitions/${c.id}/scoring/print`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
              Print the standings (PDF)
            </Link>
          </p>
        )}
        {standings ? (
          <StandingsView standings={standings} table={table} basePath={`/competitions/${c.id}/scoring`} />
        ) : (
          <p className="max-w-[60ch] text-[17px] text-muted-foreground">
            Standings are off{canManage ? '. Turn them on above.' : '.'}
          </p>
        )}
      </section>
    </main>
  )
}
