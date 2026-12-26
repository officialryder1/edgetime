import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EventFacts } from '@/components/competitions/event-facts'
import { RoundPicker } from '@/components/competitions/round-picker'
import { HeatBoard, RoundSummary } from '@/components/results/heat-board'
import { OverallTable } from '@/components/results/overall-table'
import { ResultsKey } from '@/components/results/results-key'
import { isField, loadEventSummary, roundBoard, summaryRounds } from '@/lib/event-summary'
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

const STATE_ASIDE = { none: '', 'start-list': '', live: 'Live', official: 'Official' } as const

export default async function PublicResultsPage({ params, searchParams }: PageProps<'/results/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const loaded = await loadPublicCompetition(id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const tz = c.timezone

  // Published meets: data shared between visitors for a few seconds (lib/public-cache.ts). Drafts: the owner's session.
  const { rounds, progress: progressRows } = loaded.shared ? await sharedRounds(c.id) : await roundsData(supabase, c.id)
  const progress = new Map(progressRows.map((p) => [p.event_round_id, p]))
  // Rounds with a start list; until then a round has nothing to show.
  const shown = rounds.filter((r) => roundState(progress.get(r.id)) !== 'none')
  const live = shown.find((r) => roundState(progress.get(r.id)) === 'live')
  const load = (r: Round) => (loaded.shared ? sharedRoundBoard(r.id, r.eventId, isField(r), r.overall) : roundBoardData(supabase, r.id, r.eventId, isField(r), r.overall))
  // An event with results also has a summary of all its rounds, listed before the first of them.
  const summaryId = (eventId: string) => `summary-${eventId}`
  const summaryState = (eventId: string) => {
    const states = summaryRounds(rounds, eventId).map((r) => roundState(progress.get(r.id)))
    return states.length > 0 && states.every((s) => s === 'official') ? 'official' : states.some((s) => s === 'live' || s === 'official') ? 'live' : 'none'
  }
  const whole = summaryRounds(shown, shown.find((r) => summaryId(r.eventId) === query.round)?.eventId)
  const selected = shown.find((r) => r.id === query.round) ?? whole[0] ?? live ?? shown[0]

  const renderedAt = new Date().toISOString()
  // Refresh while results may still arrive: from the morning of the first day to the evening of the last.
  const now = new Date(renderedAt).getTime()
  const during = now >= new Date(c.starts_at).getTime() - 12 * 3600_000 && now <= new Date(c.ends_at).getTime() + 12 * 3600_000
  let board = null
  if (whole.length > 0) {
    const { eventId, eventName, label, sex, def, facts } = whole[0]!
    const { athletes } = await loadEventSummary(whole, load)
    const official = summaryState(eventId) === 'official'
    board = (
      <div className="min-w-0">
        <div className="mb-6 border-b-2 border-sprint pb-3">
          <h2 className="text-[28px] font-extrabold italic leading-tight text-night sm:text-[32px]"><GenderText>{label}</GenderText></h2>
          <EventFacts {...facts} className="mt-1 text-[15px]" />
        </div>
        {!official && during && <div className="mb-4"><LiveRefresh renderedAt={renderedAt} timeZone={tz} /></div>}
        {athletes.length > 0 ? (
          <RoundSummary title={`${eventName} summary`} sex={sex} athletes={athletes} unitWord="" kind={def.result_type as ResultKind} road={def.road_race_profile} official={official} relay={def.category === 'relay'} />
        ) : (
          <p className="text-[17px] text-muted-foreground">No results yet.</p>
        )}
      </div>
    )
  } else if (selected) {
    const kind = selected.def.result_type as ResultKind
    const isJump = selected.def.category === 'jump'
    const data = await load(selected)
    const { combined } = data
    const { heats, series } = roundBoard(selected, data)
    const unitWord = unitOf(selected) === 'heat' ? 'Heat' : 'Group'
    const summary = heats.length > 1 ? roundSummary(heats, kind) : []
    const relay = selected.def.category === 'relay'
    const state = roundState(progress.get(selected.id))
    const rule = roundAdvances(selected.kind) ? advanceRule(selected.advanceByPlace, selected.advanceByTime) : null
    board = (
      <div className="min-w-0">
        <div className="border-b-2 border-sprint pb-3">
          <h2 className="text-[28px] font-extrabold italic leading-tight text-night sm:text-[32px]"><GenderText>{selected.label}</GenderText></h2>
          <p className="mt-1 text-[16px] font-semibold text-night/80">
            {selected.name}
            {selected.startsAt && `, ${formatCompetitionDay(selected.startsAt, tz)}, ${formatCompetitionTime(selected.startsAt, tz)}`}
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
          {state !== 'official' && during && <LiveRefresh renderedAt={renderedAt} timeZone={tz} />}
        </div>
        <div className="mt-6 grid gap-6">
          {selected.overall && <OverallTable rows={combined} parts={rounds.filter((r) => r.eventId === selected.eventId && r.part !== null).sort((a, b) => a.part! - b.part!)} />}
          {!selected.overall && heats.map((h) => (
            <HeatBoard
              sex={selected.sex}
              key={h.id}
              heat={h}
              unitWord={unitWord}
              placeWord={selected.def.uses_lanes ? 'Lane' : 'Order'}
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
              sex={selected.sex}
              athletes={summary}
              unitWord={unitWord}
              kind={kind}
              road={selected.def.road_race_profile}
              official={state === 'official'}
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
      {selected ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
          <RoundPicker
            rounds={shown.flatMap((r, i) => {
              const round = { id: r.id, name: r.name, label: r.label, time: r.startsAt ? formatCompetitionTime(r.startsAt, tz) : '' }
              const first = shown.findIndex((x) => x.eventId === r.eventId) === i
              return first && summaryState(r.eventId) !== 'none' ? [{ id: summaryId(r.eventId), name: `${r.eventName} summary`, label: r.label, time: '' }, round] : [round]
            })}
            selectedId={whole[0] ? summaryId(whole[0].eventId) : selected.id}
            path={`/results/${c.id}`}
            aside={(rid) => STATE_ASIDE[rid.startsWith('summary-') ? summaryState(rid.slice('summary-'.length)) : roundState(progress.get(rid))]}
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
