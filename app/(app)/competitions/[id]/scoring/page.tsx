import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setScoreBy, setScoringPoints } from '@/app/(app)/competitions/scoring-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { StandingsView } from '@/components/results/standings'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { loadCompetition } from '@/lib/competition-access'
import { SCORING_PRESETS, presetOf } from '@/lib/scoring'
import { loadStandings } from '@/lib/standings'

export const metadata: Metadata = { title: 'Scoring — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'scoring-on': { tone: 'success', text: 'Points table saved. Standings use it from now on.' },
  'scoring-off': { tone: 'success', text: 'Scoring is off. No standings are shown.' },
  'by-clubs': { tone: 'success', text: 'Team standings now count athletes’ clubs.' },
  'by-teams': { tone: 'success', text: 'Team standings now count the meet’s teams from the Teams tab.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

const ORDINAL = ['1st', '2nd', '3rd']
const ordinal = (n: number) => ORDINAL[n] ?? `${n + 1}th`

/** "1st 8, 2nd 7, 3rd 6 and so on" for the cards; short enough to sit on two lines at 375px. */
const describe = (points: readonly number[]) =>
  points.length === 0 ? 'No standings are shown' : `${points.slice(0, 3).map((p, i) => `${ordinal(i)} ${p}`).join(', ')}${points.length > 3 ? `, down to ${ordinal(points.length - 1)} ${points.at(-1)}` : ''}`

export default async function ScoringPage({ params, searchParams }: PageProps<'/competitions/[id]/scoring'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/scoring`)
  if (!isStaff) notFound()

  const { data: setting } = await supabase.from('competitions').select('scoring_points, score_by').eq('id', c.id).maybeSingle()
  const points = setting?.scoring_points ?? []
  const preset = presetOf(points)
  const byTeams = setting?.score_by === 'teams'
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

      <section aria-labelledby="points" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="points" className="text-[22px] font-bold italic text-night">
            Points table
          </h2>
          <p className="text-[16px] text-night">
            {scored ? (
              <>
                <span className="font-display text-[20px] font-semibold tabular-nums">{preset?.label ?? points.join('-')}</span>
                <span className="text-muted-foreground">, top {points.length} score</span>
              </>
            ) : (
              <span className="text-muted-foreground">No scoring</span>
            )}
          </p>
        </div>

        {canManage ? (
          <details className="mt-2" open={!scored}>
            <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep">{scored ? 'Change the points table' : 'Choose a points table'}</summary>
            <form action={setScoringPoints} className="mt-3">
              <input type="hidden" name="competition_id" value={c.id} />
              <fieldset>
                <legend className="sr-only">Points table</legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {SCORING_PRESETS.map((p) => (
                    <label
                      key={p.key}
                      className="relative flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border py-3 pl-4 pr-3 transition-colors hover:bg-ice/60 has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
                    >
                      <input type="radio" name="preset" value={p.key} defaultChecked={preset?.key === p.key} required className="mt-1 size-5 shrink-0 accent-sprint-deep" />
                      <span className="grid gap-0.5">
                        <span className="font-display text-[20px] font-semibold leading-tight tabular-nums text-night">{p.label}</span>
                        <span className="text-[14px] leading-snug text-muted-foreground">{describe(p.points)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit" className="mt-4">
                Save points table
              </Button>
            </form>
          </details>
        ) : (
          <p className="mt-1 text-[15px] text-muted-foreground">A manager of this competition chooses the points table.</p>
        )}
      </section>

      {scored && (
        <section aria-labelledby="who-scores" className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="who-scores" className="text-[22px] font-bold italic text-night">
              Who scores
            </h2>
            <p className="text-[16px] text-night">{byTeams ? 'The meet’s teams' : 'Clubs'}</p>
          </div>
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
            {byTeams ? (
              <>
                Points go to the teams on the{' '}
                <Link href={`/competitions/${c.id}/teams`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Teams tab
                </Link>
                . Athletes in no team score for nobody.
              </>
            ) : (
              'Points go to each athlete’s club. Use the meet’s own teams instead when athletes compete for their state or school.'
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

      <section aria-label="Standings" className="mt-10">
        {standings ? (
          <StandingsView standings={standings} table={table} basePath={`/competitions/${c.id}/scoring`} />
        ) : (
          <p className="max-w-[60ch] text-[17px] text-muted-foreground">
            Scoring is off, so no standings are shown{canManage ? '. Choose a points table above to turn them on.' : '.'}
          </p>
        )}
      </section>
    </main>
  )
}
