import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EventFacts } from '@/components/competitions/event-facts'
import { RoundPicker } from '@/components/competitions/round-picker'
import { HeatBoard, RoundSummary } from '@/components/results/heat-board'
import { OverallTable } from '@/components/results/overall-table'
import { ResultsKey } from '@/components/results/results-key'
import { heatName } from '@/lib/race-events'
import { isField, roundBoard } from '@/lib/round-board'
import { LiveRefresh } from '@/components/ui/live-refresh'
import { GenderText } from '@/components/ui/gender-text'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { advanceRule, roundAdvances } from '@/lib/events'
import { roundState, roundSummary } from '@/lib/results-board'
import type { ResultKind } from '@/lib/results'
import { roundBoardData, roundsData, sharedRoundBoard, sharedRounds } from '@/lib/public-cache'
import { unitOf, type Round } from '@/lib/rounds'
import { loadPublicCompetition } from './competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) return { title: 'Results — EdgeTime' }
  const c = loaded.competition
  return {
    title: `${c.name}: results — EdgeTime`,
    description: `Start lists and results of ${c.name}${c.city ? `, ${c.city}` : ''}.`,
    robots: c.status === 'draft' ? { index: false } : undefined,
  }
}

/** One line in the list: a round, its summary, or one of its heats. */
type Item = { id: string; round: Round; heat: number | null; name: string; startsAt: string | null; state: ReturnType<typeof roundState> }

const STATE_ASIDE = { none: '', 'start-list': '', live: 'Live', official: 'Official' } as const

export default async function PublicResultsPage({ params, searchParams }: PageProps<'/results/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const loaded = await loadPublicCompetition(id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const tz = c.timezone

  // Published meets: data shared between visitors for a few seconds (lib/public-cache.ts). Drafts: the owner's session.
  const { rounds, progress: progressRows, heats: heatRows } = loaded.shared ? await sharedRounds(c.id) : await roundsData(supabase, c.id)
  const progress = new Map(progressRows.map((p) => [p.event_round_id, p]))
  // Rounds with a start list; until then a round has nothing to show.
  const shown = rounds.filter((r) => roundState(progress.get(r.id)) !== 'none')
  // A round with one heat is one item. With more, each heat has its own, after a summary of them all once there are results.
  const items = shown.flatMap((round): Item[] => {
    const state = roundState(progress.get(round.id))
    const own = heatRows.filter((h) => h.event_round_id === round.id)
    if (own.length < 2) return [{ id: round.id, round, heat: null, name: round.name, startsAt: round.startsAt, state }]
    const word = unitOf(round) === 'heat' ? 'Heat' : 'Group'
    const each = own.map((h) => ({
      id: `${round.id}:${h.number}`,
      round,
      heat: h.number,
      name: heatName(round, word, h.number),
      startsAt: h.starts_at ?? round.startsAt,
      state: roundState({ heats: 1, started: Number(h.started), official: Number(h.official) }),
    }))
    return state === 'start-list' ? each : [{ id: `${round.id}:summary`, round, heat: null, name: `${round.name} summary`, startsAt: round.startsAt, state }, ...each]
  })
  // A link to a round opens its summary, or its first heat before there are results.
  const item = items.find((i) => i.id === query.round) ?? items.find((i) => i.round.id === query.round) ?? items.find((i) => i.state === 'live') ?? items[0]
  const selected = item?.round

  const renderedAt = new Date().toISOString()
  // Refresh while results may still arrive: from the morning of the first day to the evening of the last.
  const now = new Date(renderedAt).getTime()
  const during = now >= new Date(c.starts_at).getTime() - 12 * 3600_000 && now <= new Date(c.ends_at).getTime() + 12 * 3600_000
  let board = null
  if (item && selected) {
    const kind = selected.def.result_type as ResultKind
    const isJump = selected.def.category === 'jump'
    const field = isField(selected)
    const data = loaded.shared
      ? await sharedRoundBoard(selected.id, selected.eventId, field, selected.overall)
      : await roundBoardData(supabase, selected.id, selected.eventId, field, selected.overall)
    const { combined } = data
    const { heats, series } = roundBoard(selected, data)
    const unitWord = unitOf(selected) === 'heat' ? 'Heat' : 'Group'
    const placeWord = selected.def.uses_lanes ? 'Lane' : 'Order'
    const summary = item.heat === null && heats.length > 1 ? roundSummary(heats, kind) : []
    const relay = selected.def.category === 'relay'
    const rule = roundAdvances(selected.kind) ? advanceRule(selected.advanceByPlace, selected.advanceByTime) : null
    board = (
      <div className="min-w-0">
        <div className="border-b-2 border-sprint pb-3">
          <h2 className="text-[28px] font-extrabold italic leading-tight text-night sm:text-[32px]"><GenderText>{selected.label}</GenderText></h2>
          <p className="mt-1 text-[16px] font-semibold text-night/80">
            {item.name}
            {item.startsAt && `, ${formatCompetitionDay(item.startsAt, tz)}, ${formatCompetitionTime(item.startsAt, tz)}`}
          </p>
          <EventFacts {...selected.facts} className="mt-1 text-[15px]" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          {rule ? (
            <p className="text-[15px] text-muted-foreground">
              Through to the next round: {rule}. Q on place in each {unitWord.toLowerCase()}, q on {kind === 'time' ? 'time' : 'mark'}.
            </p>
          ) : (
            <span />
          )}
          {item.state !== 'official' && during && <LiveRefresh renderedAt={renderedAt} timeZone={tz} />}
        </div>
        <div className="mt-6 grid gap-6">
          {selected.overall && <OverallTable rows={combined} parts={rounds.filter((r) => r.eventId === selected.eventId && r.part !== null).sort((a, b) => a.part! - b.part!)} />}
          {!selected.overall && summary.length === 0 && heats.filter((h) => item.heat === null || h.number === item.heat).map((h) => (
            <HeatBoard
              sex={selected.sex}
              key={h.id}
              heat={h}
              unitWord={unitWord}
              placeWord={placeWord}
              kind={kind}
              road={selected.def.road_race_profile}
              athleteWind={selected.def.wind_measured && isJump}
              timeZone={tz}
              relay={relay}
              series={series}
            />
          ))}
          {summary.length > 0 && (
            <RoundSummary
              title={item.name}
              placeWord={placeWord}
              sex={selected.sex}
              athletes={summary}
              unitWord={unitWord}
              kind={kind}
              road={selected.def.road_race_profile}
              official={item.state === 'official'}
              relay={relay}
            />
          )}
          {!selected.overall && <ResultsKey kind={kind} wind={selected.def.wind_measured} rounds={rule !== null} />}
        </div>
      </div>
    )
  }

  return (
    <>
      {item ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
          <RoundPicker
            rounds={items.map((i) => ({ id: i.id, name: i.name, label: i.round.label, time: i.startsAt ? formatCompetitionTime(i.startsAt, tz) : '' }))}
            selectedId={item.id}
            path={`/results/${c.id}`}
            aside={(id) => STATE_ASIDE[items.find((i) => i.id === id)!.state]}
          />
          {board}
        </div>
      ) : (
        <p className="mt-10 max-w-[60ch] text-[17px] text-muted-foreground">
          Start lists and results appear here once the organizers publish them. Until then, see the{' '}
          <Link href={`/results/${c.id}/schedule`} className="font-medium text-sprint-deep underline underline-offset-4">
            schedule
          </Link>{' '}
          and the{' '}
          <Link href={`/results/${c.id}/events`} className="font-medium text-sprint-deep underline underline-offset-4">
            events
          </Link>
          .
        </p>
      )}
    </>
  )
}
