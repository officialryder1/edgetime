import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EventFacts } from '@/components/competitions/event-facts'
import { NUM, printCountry, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { allRows } from '@/lib/all-rows'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { entrant } from '@/lib/entrants'
import { formatMark, type ResultKind } from '@/lib/results'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { loadRounds, unitOf } from '@/lib/rounds'
import { nameColor } from '@/lib/athletes'
import { loadBibs } from '@/lib/bibs'

export const metadata: Metadata = { title: 'Start list — EdgeTime' }

type Round = Awaited<ReturnType<typeof loadRounds>>[number]
type Client = Awaited<ReturnType<typeof loadCompetition>>['supabase']

/** One page per round, or ?round=all for every round that has a start list, each on its own page. */
export default async function StartListPrintPage({ params, searchParams }: PageProps<'/competitions/[id]/start-lists/print'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const all = query.round === 'all'
  const back = {
    href: `/competitions/${id}/start-lists${typeof query.round === 'string' && !all ? `?round=${encodeURIComponent(query.round)}` : ''}`,
    label: 'Back to start lists',
  }
  const { supabase, competition: c, isStaff } = await loadCompetition(id, `/competitions/${id}/start-lists`)
  if (!isStaff) notFound()

  const [allRounds, bibOf] = await Promise.all([loadRounds(supabase, c.id), loadBibs(supabase, c.id)])
  const rounds = allRounds.filter((r) => !r.overall)

  if (all) {
    const withHeats = await allRows((from, to) =>
      supabase.from('heats').select('event_round_id').in('event_round_id', rounds.map((r) => r.id)).order('id').range(from, to),
    )
    const listed = new Set(withHeats.map((h) => h.event_round_id))
    const shown = rounds.filter((r) => listed.has(r.id))
    return (
      <PrintSheet competition={c} back={back} title="Start lists" subtitle={`${shown.length} ${shown.length === 1 ? 'round' : 'rounds'}, in schedule order`}>
        {shown.length === 0 ? (
          <p className="mt-4">No start lists yet.</p>
        ) : (
          shown.map((r, i) => (
            <div key={r.id} className={i > 0 ? 'mt-10 break-before-page print:mt-0' : undefined}>
              <h2 className="mt-6 border-b border-black pb-1 font-display text-[22px] font-bold italic leading-tight">
                {r.label}
                <span className="block text-[14px] font-semibold not-italic">{when(r, c.timezone)}</span>
              </h2>
              <RoundStartList supabase={supabase} rounds={rounds} selected={r} tz={c.timezone} bibOf={bibOf} />
            </div>
          ))
        )}
      </PrintSheet>
    )
  }

  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]
  if (!selected) {
    return (
      <PrintSheet competition={c} back={back} title="Start list">
        <p className="mt-4">There are no events yet.</p>
      </PrintSheet>
    )
  }
  return (
    <PrintSheet competition={c} back={back} title={`${selected.label}: start list`} subtitle={when(selected, c.timezone)}>
      <RoundStartList supabase={supabase} rounds={rounds} selected={selected} tz={c.timezone} bibOf={bibOf} />
    </PrintSheet>
  )
}

const when = (r: Round, tz: string) =>
  `${r.name}${r.startsAt ? `, ${formatCompetitionDay(r.startsAt, tz)}, ${formatCompetitionTime(r.startsAt, tz)}` : ''}`

/** The heats of one round with lanes or order, bibs, clubs, PB and SB, and for later rounds how each athlete got through. */
async function RoundStartList({ supabase, rounds, selected, tz, bibOf }: { supabase: Client; rounds: Round[]; selected: Round; tz: string; bibOf: Map<string, number> }) {
  const previous = selected.previous ? rounds.find((r) => r.id === selected.previous!.id) : undefined
  const [{ data: heatRows }, entries, bestRows, prevRound] = await Promise.all([
    supabase.from('heats').select('id, number, lanes, starts_at, heat_assignments(id, position, entry_id)').eq('event_round_id', selected.id).order('number'),
    allRows((from, to) =>
      supabase
        .from('entries')
        .select('id, status, absent_at, athlete_id, team_name, athletes(first_name, last_name, sex, country_code, clubs(name, short_name)), relay_members(leg, athletes(first_name, last_name))')
        .eq('competition_event_id', selected.eventId)
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) => supabase.rpc('round_bests', { p_round: selected.id }).order('entry_id').range(from, to)),
    previous ? loadRoundResults(supabase, previous.id) : Promise.resolve([]),
  ])
  const kind = selected.def.result_type as ResultKind
  const relay = selected.def.category === 'relay'
  const unitWord = unitOf(selected) === 'heat' ? 'Heat' : 'Group'
  const placeWord = selected.def.uses_lanes ? 'Lane' : 'Order'
  const bestsOf = new Map(bestRows.map((b) => [b.entry_id, b]))
  // Later rounds: how each athlete got here, their mark in the round before and Q (on place) or q (on time).
  const prevResult = new Map(prevRound.flatMap((h) => h.results).map((r) => [r.entryId, r]))
  const prevQ =
    previous && prevRound.length > 0 && prevRound.every((h) => h.official)
      ? roundQualification(prevRound, kind, previous.advanceByPlace, previous.advanceByTime).marks
      : null
  const prevLabel = previous ? previous.name : null
  const qualified = (entryId: string) => {
    const r = prevResult.get(entryId)
    const q = prevQ?.get(entryId)
    return [r?.mark != null ? formatMark(r.mark, kind, { road: selected.def.road_race_profile }) : null, q].filter(Boolean).join(' ')
  }
  const mark = (m: number | null | undefined) => (m == null ? '' : formatMark(m, kind, { road: selected.def.road_race_profile }))
  const entryOf = new Map(entries.flatMap((e) => {
    const who = entrant(e)
    return who ? [[e.id, { status: e.status, absent: e.absent_at !== null, who }] as const] : []
  }))
  const heats = (heatRows ?? []).map((h) => ({
    ...h,
    rows: [...h.heat_assignments].sort((a, b) => a.position - b.position).flatMap((a) => {
      const e = entryOf.get(a.entry_id)
      return e ? [{ ...a, ...e }] : []
    }),
  }))

  return (
    <>
      <EventFacts {...selected.facts} className="mt-2 text-[14px] text-black" />
      {heats.length === 0 ? (
        <p className="mt-4">There is no start list for this round yet.</p>
      ) : (
        heats.map((h) => (
          <section key={h.id} className="mt-6 break-inside-avoid">
            <h2 className="mb-1.5 flex items-baseline gap-3 text-[18px] font-bold italic">
              {unitWord} {h.number}
              <span className={`${NUM} text-[14px] font-semibold not-italic`}>
                {h.rows.length} {relay ? (h.rows.length === 1 ? 'team' : 'teams') : h.rows.length === 1 ? 'athlete' : 'athletes'}
                {h.lanes ? `, ${h.lanes} lanes` : ''}
                {h.starts_at && `, ${formatCompetitionTime(h.starts_at, tz)}`}
              </span>
            </h2>
            <PrintTable>
              <thead>
                <tr>
                  <th className={TH}>{placeWord}</th>
                  {!relay && <th className={TH}>Bib</th>}
                  {!relay && <th className={TH}>Country</th>}
                  <th className={TH}>{relay ? 'Team' : 'Name'}</th>
                  <th className={TH}>{relay ? 'Athletes' : 'Club'}</th>
                  {prevLabel && <th className={`${TH} text-right`}>In {prevLabel.toLowerCase()}</th>}
                  <th className={`${TH} text-right`}>PB</th>
                  <th className={`${TH} text-right`}>SB</th>
                </tr>
              </thead>
              <tbody>
                {h.rows.map((r) => {
                  const b = bestsOf.get(r.entry_id)
                  const bib = r.who.athleteId ? bibOf.get(r.who.athleteId) : undefined
                  return (
                    <tr key={r.id} className={r.status === 'scratched' ? 'text-black/60 line-through' : undefined}>
                      <td className={`${TD} ${NUM} font-bold`}>{r.position}</td>
                      {!relay && <td className={`${TD} ${NUM} font-bold`}>{bib ?? '—'}</td>}
                      {!relay && <td className={TD}>{printCountry(r.who.countryCode)}</td>}
                      <td className={`${TD} font-semibold`}>
                        <span className="inline-flex items-center gap-2">
                          <span className={nameColor(r.who.sex)}>{r.who.name}</span>
                          {r.absent && r.status !== 'scratched' && <span className="font-normal">(DNS)</span>}
                        </span>
                      </td>
                      <td className={TD}>{r.who.detail ?? 'No club'}</td>
                      {prevLabel && <td className={`${TD} ${NUM} text-right`}>{qualified(r.entry_id)}</td>}
                      <td className={`${TD} ${NUM} text-right`}>{mark(b?.pb)}</td>
                      <td className={`${TD} ${NUM} text-right`}>{b && b.sb !== b.pb ? mark(b.sb) : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </PrintTable>
          </section>
        ))
      )}
      {heats.length > 0 && prevQ && (
        <p className="mt-5 text-[13px]">Q: through on place in the {prevLabel!.toLowerCase()}. q: through on {kind === 'time' ? 'time' : 'mark'}.</p>
      )}
    </>
  )
}
