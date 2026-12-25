import { EventFacts } from '@/components/competitions/event-facts'
import { GenderText } from '@/components/ui/gender-text'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatCompetitionDay, formatCompetitionTime, utcToLocal, zoneName } from '@/lib/competitions'
import { roundState } from '@/lib/results-board'
import { roundsData, sharedRounds } from '@/lib/public-cache'
import { cn } from '@/lib/utils'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/schedule'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: schedule — EdgeTime` : 'Schedule — EdgeTime' }
}

const STATE_LINK = { none: null, 'start-list': 'Start list', live: 'Live results', official: 'Results' } as const

/** The timetable: every round by day and start time, each linking to its start list or results once there is one. */
export default async function PublicSchedulePage({ params }: PageProps<'/results/[id]/schedule'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const tz = c.timezone

  const { rounds: all, progress: progressRows } = loaded.shared ? await sharedRounds(c.id) : await roundsData(supabase, c.id)
  // Points that are added up have no start time.
  const rounds = all.filter((r) => !r.overall)
  if (rounds.length === 0) {
    return <p className="mt-10 max-w-[60ch] text-[17px] text-muted-foreground">The timetable appears here once the organizers add events and rounds.</p>
  }
  const progress = new Map(progressRows.map((p) => [p.event_round_id, p]))
  // loadRounds already runs in time order, untimed rounds last.
  const days = Map.groupBy(rounds, (r) => (r.startsAt ? utcToLocal(r.startsAt, tz).date : 'later'))

  return (
    <div className="mt-8">
      <p className="text-[15px] text-muted-foreground">Times are {zoneName(tz)}.</p>
      {[...days].map(([day, list]) => {
        const heading = day === 'later' ? 'Time to be confirmed' : formatCompetitionDay(list[0]!.startsAt!, tz)
        return (
          <section key={day} aria-label={heading} className="mt-8">
            <h2 className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">{heading}</h2>
            <ol className="divide-y divide-border border-b border-border">
              {list.map((r) => {
                const state = roundState(progress.get(r.id))
                const link = STATE_LINK[state]
                return (
                  <li key={r.id} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-1 py-3 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:items-baseline">
                    <span className="font-display text-[22px] font-bold leading-none tabular-nums text-night">
                      {r.startsAt ? formatCompetitionTime(r.startsAt, tz) : <span className="text-muted-foreground">–:–</span>}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-night"><GenderText>{r.label}</GenderText></span>
                      <span className="block text-[15px] text-muted-foreground">{r.name}</span>
                      <EventFacts {...r.facts} />
                    </span>
                    {link ? (
                      <Link
                        href={`/results/${c.id}?round=${r.id}`}
                        className={cn(
                          'col-start-2 inline-flex min-h-11 items-center text-[15px] font-semibold underline-offset-4 hover:underline sm:col-start-auto',
                          state === 'live' ? 'text-sprint-deep' : 'text-night',
                        )}
                      >
                        {link}
                      </Link>
                    ) : (
                      <span className="col-start-2 text-[15px] text-muted-foreground sm:col-start-auto">Start list not out yet</span>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
