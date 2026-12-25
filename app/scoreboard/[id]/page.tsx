import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { loadPublicCompetition } from '@/app/(public)/results/[id]/competition'
import { Flag } from '@/components/ui/flag'
import { GenderText } from '@/components/ui/gender-text'
import { LiveRefresh } from '@/components/ui/live-refresh'
import { nameColor } from '@/lib/athletes'
import { ROUND_LABEL } from '@/lib/events'
import { roundBoardData, roundsData, sharedRoundBoard, sharedRounds } from '@/lib/public-cache'
import { buildBoard, roundState } from '@/lib/results-board'
import { STATUS_LABEL, formatMark, formatWind, type ResultKind } from '@/lib/results'
import { unitOf } from '@/lib/rounds'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Scoreboard — EdgeTime', robots: { index: false } }

/** One heat, large, for a screen at the track. It reads what the public may see and refreshes by itself. */
export default async function ScoreboardPage({ params, searchParams }: PageProps<'/scoreboard/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const loaded = await loadPublicCompetition(id)
  if (!loaded) notFound()
  const { supabase, competition: c, shared } = loaded
  const { rounds, progress } = shared ? await sharedRounds(c.id) : await roundsData(supabase, c.id)
  const live = progress.find((p) => roundState(p) === 'live')?.event_round_id
  const round = rounds.find((r) => r.id === query.round) ?? rounds.find((r) => r.id === live)
  if (!round) notFound()

  const kind = round.def.result_type as ResultKind
  const { rows } = shared ? await sharedRoundBoard(round.id, round.eventId, false) : await roundBoardData(supabase, round.id, round.eventId, false)
  const heats = buildBoard(rows, kind, round.advanceByPlace, round.advanceByTime)
  const heat = heats.find((h) => String(h.number) === query.heat) ?? heats[0]
  const official = heat?.state === 'official' || heat?.state === 'corrected'

  return (
    <main className="flex min-h-dvh flex-col bg-night px-[3vw] py-[3vh] text-line [--men:#6cc4ff] [--women:#ff9ac6]">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-b-4 border-sprint pb-[2vh]">
        <div className="min-w-0">
          <p className="text-[clamp(1rem,1.6vw,2rem)] font-medium text-line/75">{c.name}</p>
          <h1 className="text-[clamp(2rem,4.4vw,5.5rem)] font-extrabold italic leading-none text-line">
            <GenderText>{round.label}</GenderText>
          </h1>
        </div>
        <p className="font-display text-[clamp(1.25rem,2.4vw,3rem)] font-semibold leading-tight">
          {ROUND_LABEL[round.kind]}
          {heat && heats.length > 1 && `, ${unitOf(round)} ${heat.number}`}
          {heat && heat.wind !== null && <span className="ml-[1.5vw] tabular-nums text-line/75">wind {formatWind(heat.wind)}</span>}
        </p>
      </header>

      {heat ? (
        <ol className="mt-[2vh] grid flex-1 content-start">
          {heat.athletes.map((a) => (
            <li key={a.entryId} className="grid grid-cols-[1.6em_minmax(0,1fr)_auto] items-center gap-x-[1.5vw] border-b border-line/15 py-[1.1vh] text-[clamp(1.25rem,3vw,3.75rem)] leading-tight">
              <span className="font-display font-bold tabular-nums">{heat.state === 'start-list' ? a.position : (a.place ?? '–')}</span>
              <span className="min-w-0">
                <span className="flex items-center gap-[0.35em] font-semibold">
                  <Flag code={a.countryCode} />
                  <span className={cn('min-w-0 break-words', nameColor(a.sex))}>{a.name}</span>
                </span>
                {a.club && <span className="block text-[0.5em] text-line/70">{a.club}</span>}
              </span>
              <span className={cn('font-display font-bold tabular-nums', official ? 'text-amber' : 'text-line')}>
                {a.qualifier && <span className="mr-[0.5em] text-[0.7em] text-sprint">{a.qualifier}</span>}
                {a.status === 'ok' && a.mark !== null ? formatMark(a.mark, kind, { road: round.def.road_race_profile }) : a.status ? STATUS_LABEL[a.status] : ''}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-[4vh] text-[clamp(1.25rem,2.4vw,3rem)]">The start list is not out yet.</p>
      )}

      <footer className="mt-[2vh] flex flex-wrap items-center justify-between gap-4 [&_p]:text-line/70">
        <p className="text-[15px]">{heat && (official ? 'Official' : heat.state === 'start-list' ? 'Start list' : 'Provisional')}</p>
        <LiveRefresh renderedAt={new Date().toISOString()} timeZone={c.timezone} every={15_000} />
      </footer>
    </main>
  )
}
