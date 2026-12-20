import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NUM, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { Flag } from '@/components/ui/flag'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { entrant } from '@/lib/entrants'
import { ROUND_LABEL } from '@/lib/events'
import { formatMark, type ResultKind } from '@/lib/results'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { loadRounds, unitOf } from '@/lib/rounds'

export const metadata: Metadata = { title: 'Start list — EdgeTime' }

export default async function StartListPrintPage({ params, searchParams }: PageProps<'/competitions/[id]/start-lists/print'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const back = { href: `/competitions/${id}/start-lists${typeof query.round === 'string' ? `?round=${encodeURIComponent(query.round)}` : ''}`, label: 'Back to start lists' }
  const { supabase, competition: c, isStaff } = await loadCompetition(id, `/competitions/${id}/start-lists`)
  if (!isStaff) notFound()

  const rounds = await loadRounds(supabase, c.id)
  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]
  if (!selected) {
    return (
      <PrintSheet competition={c} back={back} title="Start list">
        <p className="mt-4">There are no events yet.</p>
      </PrintSheet>
    )
  }

  const previous = selected.previous ? rounds.find((r) => r.id === selected.previous!.id) : undefined
  const [{ data: heatRows }, { data: entries }, { data: bibs }, { data: bestRows }, prevRound] = await Promise.all([
    supabase.from('heats').select('id, number, lanes, heat_assignments(id, position, entry_id)').eq('event_round_id', selected.id).order('number'),
    supabase
      .from('entries')
      .select('id, status, athlete_id, team_name, athletes(first_name, last_name, country_code, clubs(name, short_name)), relay_members(leg, athletes(first_name, last_name))')
      .eq('competition_event_id', selected.eventId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    supabase.rpc('round_bests', { p_round: selected.id }),
    previous ? loadRoundResults(supabase, previous.id) : Promise.resolve([]),
  ])

  const kind = selected.def.result_type as ResultKind
  const relay = selected.def.category === 'relay'
  const unitWord = unitOf(selected) === 'heat' ? 'Heat' : 'Group'
  const placeWord = selected.def.uses_lanes ? 'Lane' : 'Order'
  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const bestsOf = new Map((bestRows ?? []).map((b) => [b.entry_id, b]))
  // Later rounds: how each athlete got here, their mark in the round before and Q (on place) or q (on time).
  const prevResult = new Map(prevRound.flatMap((h) => h.results).map((r) => [r.entryId, r]))
  const prevQ =
    previous && prevRound.length > 0 && prevRound.every((h) => h.official)
      ? roundQualification(prevRound, kind, previous.advanceByPlace, previous.advanceByTime).marks
      : null
  const prevLabel = previous ? ROUND_LABEL[previous.kind] : null
  const qualified = (entryId: string) => {
    const r = prevResult.get(entryId)
    const q = prevQ?.get(entryId)
    return [r?.mark != null ? formatMark(r.mark, kind, { road: selected.def.road_race_profile }) : null, q].filter(Boolean).join(' ')
  }
  const mark = (m: number | null | undefined) => (m == null ? '' : formatMark(m, kind, { road: selected.def.road_race_profile }))
  const entryOf = new Map((entries ?? []).flatMap((e) => {
    const who = entrant(e)
    return who ? [[e.id, { status: e.status, who }] as const] : []
  }))
  const subtitle = `${ROUND_LABEL[selected.kind]}${
    selected.startsAt ? `, ${formatCompetitionDay(selected.startsAt, c.timezone)}, ${formatCompetitionTime(selected.startsAt, c.timezone)}` : ''
  }`
  const heats = (heatRows ?? []).map((h) => ({
    ...h,
    rows: [...h.heat_assignments].sort((a, b) => a.position - b.position).flatMap((a) => {
      const e = entryOf.get(a.entry_id)
      return e ? [{ ...a, ...e }] : []
    }),
  }))

  return (
    <PrintSheet competition={c} back={back} title={`${selected.label}: start list`} subtitle={subtitle}>
      {heats.length === 0 ? (
        <p className="mt-4">There is no start list for this round yet.</p>
      ) : (
        heats.map((h) => (
          <section key={h.id} className="mt-6 break-inside-avoid">
            <h2 className="mb-1.5 flex items-baseline gap-3 text-[18px] font-bold italic">
              {unitWord} {h.number}
              <span className={`${NUM} text-[14px] font-semibold not-italic`}>
                {h.rows.length} {relay ? 'teams' : 'athletes'}
                {h.lanes ? `, ${h.lanes} lanes` : ''}
              </span>
            </h2>
            <PrintTable>
              <thead>
                <tr>
                  <th className={TH}>{placeWord}</th>
                  {!relay && <th className={TH}>Bib</th>}
                  <th className={TH}>{relay ? 'Team' : 'Name'}</th>
                  <th className={TH}>{relay ? 'Runners' : 'Club'}</th>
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
                      <td className={`${TD} font-semibold`}>
                        <span className="inline-flex items-center gap-2">
                          <Flag code={r.who.countryCode} />
                          {r.who.name}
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
    </PrintSheet>
  )
}
