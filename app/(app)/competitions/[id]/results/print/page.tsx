import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NUM, printCountry, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { overallRows, type CombinedRow } from '@/lib/combined'
import { isField, loadEventSummary, summaryRounds } from '@/lib/event-summary'
import { roundBoardData } from '@/lib/public-cache'
import { entrant } from '@/lib/entrants'
import { buildBoard, roundSummary, type BoardAthlete, type BoardRow } from '@/lib/results-board'
import { loadRoundResults } from '@/lib/round-results'
import { seriesText } from '@/lib/field'
import { isRecordKind, type RecordMark } from '@/lib/records'
import { STATUS_LABEL, formatMark, formatWind, type ResultKind } from '@/lib/results'
import { loadRounds, unitOf } from '@/lib/rounds'
import { nameColor } from '@/lib/athletes'

export const metadata: Metadata = { title: 'Results — EdgeTime' }

export default async function ResultsPrintPage({ params, searchParams }: PageProps<'/competitions/[id]/results/print'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const back = { href: `/competitions/${id}/results${typeof query.round === 'string' ? `?round=${encodeURIComponent(query.round)}` : ''}`, label: 'Back to results' }
  const { supabase, competition: c, isStaff } = await loadCompetition(id, `/competitions/${id}/results`)
  if (!isStaff) notFound()

  const rounds = await loadRounds(supabase, c.id)
  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]
  if (!selected) {
    return (
      <PrintSheet competition={c} back={back} title="Results">
        <p className="mt-4">There are no events yet.</p>
      </PrintSheet>
    )
  }

  const whole = summaryRounds(rounds, query.event)
  if (whole.length > 0) {
    const { athletes, official } = await loadEventSummary(whole, (r) => roundBoardData(supabase, r.id, r.eventId, isField(r), false))
    const { eventId, label, def } = whole[0]!
    const team = def.category === 'relay'
    return (
      <PrintSheet competition={c} back={{ href: `/competitions/${id}/results?event=${eventId}&view=summary`, label: 'Back to results' }} title={`${label}: summary`} subtitle={official ? 'Official' : 'Provisional (not yet official)'}>
        {athletes.length === 0 ? (
          <p className="mt-4">There are no results yet.</p>
        ) : (
          <PrintTable>
            <thead>
              <tr>
                <th className={TH}>Place</th>
                {!team && <th className={TH}>Bib</th>}
                {!team && <th className={TH}>Country</th>}
                <th className={TH}>{team ? 'Team' : 'Name'}</th>
                <th className={TH}>{team ? 'Runners' : 'Club'}</th>
                <th className={TH}>Round</th>
                <th className={`${TH} text-right`}>{def.result_type === 'time' ? 'Time' : 'Mark'}</th>
              </tr>
            </thead>
            <tbody>
              {athletes.map((a) => (
                <tr key={a.entryId} className="break-inside-avoid">
                  <td className={`${TD} ${NUM} font-bold`}>{a.rank ?? ''}</td>
                  {!team && <td className={`${TD} ${NUM}`}>{a.bib ?? '—'}</td>}
                  {!team && <td className={TD}>{printCountry(a.countryCode)}</td>}
                  <td className={`${TD} font-semibold`}>
                    <span className={nameColor(a.sex)}>{a.name}</span>
                  </td>
                  <td className={TD}>{a.club ?? 'No club'}</td>
                  <td className={TD}>{a.from}</td>
                  <td className={`${TD} ${NUM} text-right font-bold`}>{a.status === 'ok' && a.mark !== null ? formatMark(a.mark, def.result_type as ResultKind, { road: def.road_race_profile }) : STATUS_LABEL[a.status]}</td>
                </tr>
              ))}
            </tbody>
          </PrintTable>
        )}
      </PrintSheet>
    )
  }

  if (selected.overall) {
    const { data } = await supabase.rpc('combined_results', { p_event: selected.eventId })
    const combined: CombinedRow[] = data ?? []
    const board = buildBoard(overallRows(combined), 'points', null, null)[0]
    const parts = rounds.filter((r) => r.eventId === selected.eventId && r.part !== null).sort((a, b) => a.part! - b.part!)
    return (
      <PrintSheet competition={c} back={back} title={`${selected.label}: overall points`} subtitle={board?.state === 'official' ? 'Official' : 'Provisional (not yet official)'}>
        {!board ? (
          <p className="mt-4">There are no results yet.</p>
        ) : (
          <PrintTable>
            <thead>
              <tr>
                <th className={TH}>Place</th>
                <th className={TH}>Bib</th>
                <th className={TH}>Country</th>
                <th className={TH}>Name and events</th>
                <th className={`${TH} text-right`}>Points</th>
              </tr>
            </thead>
            <tbody>
              {board.athletes.map((a) => (
                <tr key={a.entryId} className="break-inside-avoid">
                  <td className={`${TD} ${NUM} font-bold`}>{a.place ?? ''}</td>
                  <td className={`${TD} ${NUM}`}>{a.bib ?? '—'}</td>
                  <td className={TD}>{printCountry(a.countryCode)}</td>
                  <td className={TD}>
                    <span className={`font-semibold ${nameColor(a.sex)}`}>{a.name}</span>
                    , {a.club ?? 'No club'}
                    <span className={`mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] ${NUM}`}>
                      {parts.map((p) => {
                        const r = combined.find((x) => x.entry_id === a.entryId && x.part === p.part)
                        return (
                          <span key={p.id}>
                            {p.def.name} <b>{r?.status ? (r.status === 'ok' ? formatMark(r.mark!, p.def.result_type) : STATUS_LABEL[r.status]) : '—'}</b>
                            {r?.points != null && ` (${r.points})`}
                          </span>
                        )
                      })}
                    </span>
                  </td>
                  <td className={`${TD} ${NUM} text-right font-bold`}>{a.status === 'ok' ? a.mark : a.status ? STATUS_LABEL[a.status] : '—'}</td>
                </tr>
              ))}
            </tbody>
          </PrintTable>
        )}
      </PrintSheet>
    )
  }

  const [heats, { data: entries }, { data: bibs }, { data: bestRows }] = await Promise.all([
    loadRoundResults(supabase, selected.id),
    supabase
      .from('entries')
      .select('id, status, athlete_id, team_name, athletes(first_name, last_name, sex, country_code, clubs(name)), relay_members(leg, athletes(first_name, last_name))')
      .eq('competition_event_id', selected.eventId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    supabase.rpc('round_bests', { p_round: selected.id }),
  ])
  const { data: recordRows } = selected.part !== null ? { data: [] } : await supabase.from('competition_records').select('kind, mark').eq('competition_event_id', selected.eventId)

  const kind = selected.def.result_type as ResultKind
  const road = selected.def.road_race_profile
  const relay = selected.def.category === 'relay'
  const isJump = selected.def.category === 'jump'
  const heatWind = selected.def.wind_measured && !isJump
  const athleteWind = selected.def.wind_measured && isJump
  const unitWord = unitOf(selected) === 'heat' ? 'Heat' : 'Group'
  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const entryOf = new Map((entries ?? []).map((e) => [e.id, { e, who: entrant(e) }]))

  // The same board the public results page uses: finishing order, places, Q and q, PB and SB.
  const rows: BoardRow[] = heats.flatMap((h) => {
    const resultOf = new Map(h.results.map((r) => [r.entryId, r]))
    return h.assigned.flatMap((a) => {
      const found = entryOf.get(a.entry_id)
      if (!found?.who) return []
      const r = resultOf.get(a.entry_id)
      return [
        {
          heat_id: h.id,
          heat_number: h.number,
          lanes: h.lanes,
          heat_wind: h.wind,
          official: h.official,
          corrected: false,
          official_at: h.approval?.approved_at ?? null,
          entry_id: a.entry_id,
          position: a.position,
          bib: found.who.athleteId ? (bibOf.get(found.who.athleteId) ?? null) : null,
          first_name: found.who.firstName,
          last_name: found.who.lastName,
          club: found.who.detail,
          country_code: found.who.countryCode,
          team_name: found.e.team_name,
          runners: found.who.detail,
          scratched: found.e.status === 'scratched',
          status: r?.status ?? null,
          mark: r?.mark ?? null,
          wind: r?.wind ?? null,
          tiebreak: r?.tiebreak ?? null,
          advance: r?.advance ?? null,
          reaction: h.extras.find((x) => x.entry_id === a.entry_id)?.reaction ?? null,
          sex: found.who.sex,
        },
      ]
    })
  })
  // Field events: each athlete's series under their club.
  const { data: attemptRows } =
    (kind === 'distance' || kind === 'height') && !relay
      ? await supabase.from('field_attempts').select('entry_id, attempt_no, height, outcome, mark, wind').eq('event_round_id', selected.id)
      : { data: [] }
  const attemptsOf = new Map<string, NonNullable<typeof attemptRows>>()
  for (const x of attemptRows ?? []) attemptsOf.set(x.entry_id, [...(attemptsOf.get(x.entry_id) ?? []), x])
  const bestsOf = new Map((bestRows ?? []).map((b) => [b.entry_id, { pb: b.pb, sb: b.sb }]))
  const board = buildBoard(rows, kind, selected.advanceByPlace, selected.advanceByTime, {
    of: bestsOf,
    wind: heatWind ? 'heat' : athleteWind ? 'athlete' : null,
    records: (recordRows ?? []).filter((x): x is RecordMark => isRecordKind(x.kind)),
  })
  const summary = board.length > 1 ? roundSummary(board, kind) : []

  const markOf = (a: BoardAthlete) =>
    a.status === 'ok' && a.mark !== null ? formatMark(a.mark, kind, { road }) : a.status ? STATUS_LABEL[a.status] : a.scratched ? 'Scratched' : '—'
  const subtitle = `${selected.name}${
    selected.startsAt ? `, ${formatCompetitionDay(selected.startsAt, c.timezone)}, ${formatCompetitionTime(selected.startsAt, c.timezone)}` : ''
  }`
  // The country, for athletes, and the name.
  const nameCell = (a: BoardAthlete) => (
    <>
      {!relay && <td className={TD}>{printCountry(a.countryCode)}</td>}
      <td className={`${TD} font-semibold`}>
        <span className={nameColor(a.sex)}>{a.name}</span>
      </td>
    </>
  )
  const markCell = (a: BoardAthlete) => (
    <td className={`${TD} ${NUM} text-right font-bold`}>
      {markOf(a)}
      {a.qualifier && <span className="ml-2 font-bold">{a.qualifier}</span>}
      {a.best && <span className="ml-2 text-[12px] font-semibold">{a.best}</span>}
      {a.record && <span className="ml-2 text-[12px] font-extrabold">{a.record}</span>}
    </td>
  )

  return (
    <PrintSheet competition={c} back={back} title={`${selected.label}: results`} subtitle={subtitle}>
      {board.length === 0 ? (
        <p className="mt-4">There is no start list for this round yet, so there are no results.</p>
      ) : (
        board.map((h) => (
          <section key={h.id} className="mt-6 break-inside-avoid">
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="flex items-baseline gap-3 text-[18px] font-bold italic">
                {unitWord} {h.number}
                {heatWind && (
                  <span className={`${NUM} text-[14px] font-semibold not-italic`}>
                    {h.wind !== null ? `wind ${formatWind(h.wind)} m/s` : 'wind not recorded'}
                  </span>
                )}
              </h2>
              <span className="text-[14px] font-semibold">
                {h.state === 'official' || h.state === 'corrected'
                  ? 'Official'
                  : h.state === 'start-list'
                    ? 'No results yet'
                    : 'Provisional (not yet official)'}
              </span>
            </div>
            <PrintTable>
              <thead>
                <tr>
                  <th className={TH}>Place</th>
                  {!relay && <th className={TH}>Bib</th>}
                  {!relay && <th className={TH}>Country</th>}
                  <th className={TH}>{relay ? 'Team' : 'Name'}</th>
                  <th className={TH}>{relay ? 'Runners' : 'Club'}</th>
                  {athleteWind && <th className={`${TH} text-right`}>Wind</th>}
                  <th className={`${TH} text-right`}>Mark</th>
                </tr>
              </thead>
              <tbody>
                {h.athletes.map((a) => (
                  <tr key={a.entryId} className={a.scratched ? 'text-black/60 line-through' : undefined}>
                    <td className={`${TD} ${NUM} font-bold`}>{a.place ?? ''}</td>
                    {!relay && <td className={`${TD} ${NUM}`}>{a.bib ?? '—'}</td>}
                    {nameCell(a)}
                    <td className={TD}>
                      {a.club ?? 'No club'}
                      {attemptsOf.has(a.entryId) && <span className={`block text-[11px] ${NUM}`}>{seriesText(attemptsOf.get(a.entryId)!)}</span>}
                    </td>
                    {athleteWind && <td className={`${TD} ${NUM} text-right`}>{a.wind !== null ? formatWind(a.wind) : ''}</td>}
                    {markCell(a)}
                  </tr>
                ))}
              </tbody>
            </PrintTable>
          </section>
        ))
      )}

      {summary.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-1.5 text-[18px] font-bold italic">All {unitWord.toLowerCase()}s ranked</h2>
          <PrintTable>
            <thead>
              <tr>
                <th className={TH}>Rank</th>
                {!relay && <th className={TH}>Bib</th>}
                {!relay && <th className={TH}>Country</th>}
                <th className={TH}>{relay ? 'Team' : 'Name'}</th>
                <th className={TH}>{unitWord}</th>
                <th className={`${TH} text-right`}>Mark</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((a) => (
                <tr key={a.entryId} className={a.scratched ? 'text-black/60 line-through' : undefined}>
                  <td className={`${TD} ${NUM} font-bold`}>{a.rank ?? ''}</td>
                  {!relay && <td className={`${TD} ${NUM}`}>{a.bib ?? '—'}</td>}
                  {nameCell(a)}
                  <td className={`${TD} ${NUM}`}>{a.heat}</td>
                  {markCell(a)}
                </tr>
              ))}
            </tbody>
          </PrintTable>
          {board.some((h) => h.state !== 'official' && h.state !== 'corrected') && (
            <p className="mt-2 text-[13px]">Provisional until every {unitWord.toLowerCase()} is official.</p>
          )}
        </section>
      )}
    </PrintSheet>
  )
}
