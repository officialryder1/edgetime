import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { EventFacts } from '@/components/competitions/event-facts'
import { HeatTable, type HeatRow } from '@/components/competitions/heat-table'
import { RaceList, type RaceEvent } from '@/components/competitions/race-list'
import { RoundSummary } from '@/components/results/heat-board'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { GenderText } from '@/components/ui/gender-text'
import { athletePhotos } from '@/lib/photos'
import { entrant } from '@/lib/entrants'
import { getViewer } from '@/lib/auth/session'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { ROUND_LABEL, advanceRule, compareKeys, roundAdvances, roundOrder, type RoundKind } from '@/lib/events'
import { attemptText, failuresInARow, FINALISTS, MAX_ATTEMPTS, type Attempt } from '@/lib/field'
import { isRecordKind, roundRecordFlags, type RecordMark } from '@/lib/records'
import { roundSummary } from '@/lib/results-board'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { STATUS_LABEL, WIND_LIMIT, bestLabel, formatMark, formatReaction, placeResults, statusesFor, windInput, type ResultKind } from '@/lib/results'
import { loadRounds, unitOf } from '@/lib/rounds'

export const metadata: Metadata = { title: 'Results — EdgeTime' }

/** "Heat 3", "Semifinal 1", "Final, heat 2". */
function heatName(kind: RoundKind, unitWord: string, number: number): string {
  return kind === 'heat' || kind === 'quarterfinal' || kind === 'semifinal' ? `${ROUND_LABEL[kind].slice(0, -1)} ${number}` : `${ROUND_LABEL[kind]}, ${unitWord.toLowerCase()} ${number}`
}

export default async function ResultsPage({ params, searchParams }: PageProps<'/competitions/[id]/results'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, canApprove, canEnterResults, isStaff } = await loadCompetition(
    id,
    `/competitions/${id}/results`,
  )
  if (!isStaff) notFound()
  const { user } = await getViewer()

  const [rounds, { data: approvalSetting }] = await Promise.all([
    loadRounds(supabase, c.id),
    supabase.from('competitions').select('two_person_approval').eq('id', c.id).maybeSingle(),
  ])
  const twoPeople = approvalSetting?.two_person_approval ?? true
  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]

  // Every heat of the meet, for the list; the ones with a standing approval are finished.
  const ids = rounds.map((r) => r.id)
  const [{ data: heatRows }, { data: activeApprovals }] = ids.length
    ? await Promise.all([
        supabase.from('heats').select('id, event_round_id, number, starts_at').in('event_round_id', ids).order('number'),
        supabase.from('heat_approvals').select('heat_id').in('event_round_id', ids).is('revoked_at', null),
      ])
    : [{ data: [] }, { data: [] }]
  const finishedHeats = new Set((activeApprovals ?? []).map((a) => a.heat_id))

  const header = (
    <>
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="results" staff={isStaff} manage={canManage} />
    </>
  )

  if (!selected) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
        {header}
        <p className="mt-10 max-w-[60ch] text-muted-foreground">
          There are no events yet.{' '}
          <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Add events first.
          </Link>
        </p>
      </main>
    )
  }

  const kind = selected.def.result_type as ResultKind
  const road = selected.def.road_race_profile
  const unit = unitOf(selected)
  const unitWord = unit === 'heat' ? 'Heat' : 'Group'
  const placeWord = selected.def.uses_lanes ? 'Lane' : 'Order'
  const isJump = selected.def.category === 'jump'
  const heatWind = selected.def.wind_measured && !isJump
  const athleteWind = selected.def.wind_measured && isJump
  // Field events (not relays) are entered attempt by attempt; their best becomes the result.
  const fieldMode = (kind === 'distance' || kind === 'height') && selected.def.category !== 'relay' ? kind : null

  const [heats, { data: entries }, { data: bibs }, { data: history }, { data: bestRows }, photos] = await Promise.all([
    loadRoundResults(supabase, selected.id),
    supabase
      .from('entries')
      .select('id, status, athlete_id, team_name, athletes(first_name, last_name, sex, country_code, clubs(name)), relay_members(leg, athletes(first_name, last_name))')
      .eq('competition_event_id', selected.eventId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    supabase
      .from('result_revisions')
      .select('heat_id, entry_id, revision_no, status, mark, reason, created_by, created_at')
      .eq('event_round_id', selected.id)
      .order('revision_no'),
    supabase.rpc('round_bests', { p_round: selected.id }),
    athletePhotos(supabase, org.id),
  ])
  const [{ data: recordRows }, { data: eventRow }] = await Promise.all([
    supabase.from('competition_records').select('kind, mark').eq('competition_event_id', selected.eventId),
    supabase.from('competition_events').select('hidden').eq('id', selected.eventId).maybeSingle(),
  ])
  const records = (recordRows ?? []).filter((x): x is RecordMark => isRecordKind(x.kind))
  const recordOf = roundRecordFlags(
    heats.flatMap((h) => h.results.filter((r) => r.status === 'ok').map((r) => ({ entryId: r.entryId, mark: r.mark, wind: heatWind ? h.wind : athleteWind ? r.wind : null }))),
    kind,
    records,
  )
  const { data: attemptRows } = fieldMode
    ? await supabase.from('field_attempts').select('heat_id, entry_id, attempt_no, height, outcome, mark, wind').eq('event_round_id', selected.id)
    : { data: [] }

  // Names of whoever entered or approved results; people the viewer may not see are described instead.
  const people = new Set<string>()
  for (const h of heats) for (const a of h.approvals) [a.approved_by, a.revoked_by].forEach((p) => p && people.add(p))
  for (const r of history ?? []) if (r.created_by) people.add(r.created_by)
  const { data: profiles } = people.size ? await supabase.from('profiles').select('id, full_name').in('id', [...people]) : { data: [] }
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, p.full_name]))
  const who = (pid: string | null) => (pid === user?.id ? 'you' : (pid && nameOf.get(pid)) || 'another official')

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const entryOf = new Map((entries ?? []).flatMap((e) => {
    const who = entrant(e)
    return who ? [[e.id, { ...e, who }] as const] : []
  }))
  const athleteName = (entryId: string) => {
    const e = entryOf.get(entryId)
    return e ? e.who.name : 'An athlete'
  }
  const bestsOf = new Map((bestRows ?? []).map((b) => [b.entry_id, b]))
  const showBest = (mark: number | null) => (mark === null ? null : formatMark(mark, kind, { road }))
  // A new PB or SB for this heat's result; wind-aided marks do not count.
  const newBest = (entryId: string, r: { status: string; mark: number | null; wind: number | null } | undefined, heatWindValue: number | null) => {
    if (!r || r.status !== 'ok') return null
    const wind = heatWind ? heatWindValue : athleteWind ? r.wind : null
    return bestLabel(r.mark, bestsOf.get(entryId), kind, (wind ?? 0) > WIND_LIMIT)
  }
  const qualification = roundQualification(heats, kind, selected.advanceByPlace, selected.advanceByTime)
  const showChange = (status: string | null, mark: number | null) => (status ? showMark(status, mark) : 'taken back')
  const showMark = (status: string, mark: number | null) =>
    status === 'ok' && mark !== null ? formatMark(mark, kind, { road }) : STATUS_LABEL[status as keyof typeof STATUS_LABEL]

  const when = (iso: string | null) => (iso ? `${formatCompetitionDay(iso, c.timezone)}, ${formatCompetitionTime(iso, c.timezone)}` : 'Time not set')
  const allOfficial = heats.length > 0 && heats.every((h) => h.official)
  const rule = advanceRule(selected.advanceByPlace, selected.advanceByTime)
  const nextRound = selected.next ? rounds.find((r) => r.id === selected.next!.id) : undefined
  // Every heat in one ranking, as on the public board; only worth showing when there is more than one heat.
  const summary =
    heats.length > 1
      ? roundSummary(
          heats.map((h) => {
            const resultOf = new Map(h.results.map((r) => [r.entryId, r]))
            return {
              id: h.id,
              number: h.number,
              lanes: null,
              wind: null,
              state: 'provisional' as const,
              officialAt: null,
              startsAt: null,
              athletes: h.assigned.map((a) => {
                const e = entryOf.get(a.entry_id)
                const r = resultOf.get(a.entry_id)
                return {
                  entryId: a.entry_id,
                  position: a.position,
                  bib: null,
                  name: athleteName(a.entry_id),
                  club: e?.who.detail ?? null,
                  countryCode: e?.who.countryCode ?? null,
                  sex: e?.who.sex ?? null,
                  scratched: e?.status === 'scratched',
                  status: r?.status ?? null,
                  mark: r?.mark ?? null,
                  tiebreak: r?.tiebreak ?? null,
                  wind: null,
                  place: null,
                  qualifier: qualification.marks.get(a.entry_id) ?? null,
                  pb: bestsOf.get(a.entry_id)?.pb ?? null,
                  sb: bestsOf.get(a.entry_id)?.sb ?? null,
                  best: newBest(a.entry_id, r, h.wind),
                }
              }),
            }
          }),
          kind,
        )
      : []

  // One heat at a time: the one asked for, or the first that is not finished, or the summary of them all.
  const asked = heats.find((h) => String(h.number) === query.heat)
  const showSummary = heats.length > 1 && !asked && (query.heat === 'summary' || allOfficial)
  const h = showSummary ? undefined : (asked ?? heats.find((x) => !x.official) ?? heats[0])
  const path = `/competitions/${c.id}/results`

  const events = new Map<string, RaceEvent & { order: number[] }>()
  for (const r of rounds) {
    const mine = (heatRows ?? []).filter((x) => x.event_round_id === r.id)
    const word = unitOf(r) === 'heat' ? 'Heat' : 'Group'
    const time = (iso: string | null) => (iso ? formatCompetitionTime(iso, c.timezone) : '')
    const item = (key: string, label: string, heat: (typeof mine)[number] | undefined, done: boolean) => ({
      key: `${r.id}:${key}`,
      href: `${path}?round=${r.id}${key ? `&heat=${key}` : ''}`,
      label,
      heatId: heat?.id ?? null,
      time: key === 'summary' ? '' : time(heat?.starts_at ?? r.startsAt),
      done,
      empty: mine.length === 0,
    })
    const event = events.get(r.eventId) ?? { id: r.eventId, sex: r.sex, name: [r.def.name, r.facts.ages?.name].filter(Boolean).join(', '), rounds: [], order: r.order }
    event.rounds.push({
      id: r.id,
      day: r.startsAt ? formatCompetitionDay(r.startsAt, c.timezone) : '',
      items:
        mine.length > 1
          ? [
              item('summary', `${ROUND_LABEL[r.kind]}, summary`, undefined, mine.every((x) => finishedHeats.has(x.id))),
              ...mine.map((x) => item(String(x.number), heatName(r.kind, word, x.number), x, finishedHeats.has(x.id))),
            ]
          : [item(mine[0] ? String(mine[0].number) : '', ROUND_LABEL[r.kind], mine[0], mine[0] ? finishedHeats.has(mine[0].id) : false)],
    })
    events.set(r.eventId, event)
  }
  // Events in programme order, each with its rounds in running order.
  const roundAt = new Map(rounds.map((r) => [r.id, roundOrder(r.kind)]))
  const raceEvents = [...events.values()]
    .sort((a, b) => compareKeys(a.order, b.order))
    .map(({ id, sex, name, rounds: own }) => ({ id, sex, name, rounds: own.sort((a, b) => roundAt.get(a.id)! - roundAt.get(b.id)!) }))
  const days = [...new Set(rounds.flatMap((r) => (r.startsAt ? [formatCompetitionDay(r.startsAt, c.timezone)] : [])))].map((d) => ({ value: d, label: d }))

  const part = h ? (heats.length > 1 ? heatName(selected.kind, unitWord, h.number) : ROUND_LABEL[selected.kind]) : showSummary ? `${ROUND_LABEL[selected.kind]}, summary` : ROUND_LABEL[selected.kind]
  const startsAt = (h && heatRows?.find((x) => x.id === h.id)?.starts_at) || selected.startsAt
  const heading = (
    <div className="min-w-0">
      <h2 id="heat-title" className="text-[24px] font-bold italic leading-tight">
        <GenderText>{selected.label}</GenderText>
      </h2>
      <p className="text-[16px] font-semibold text-muted-foreground">
        {part}
        {h && ` (${h.assigned.length})`}, {when(startsAt)}
        {rule && `. Through: ${rule}`}
      </p>
      <EventFacts {...selected.facts} className="text-[15px]" />
      {eventRow?.hidden && <p className="text-[15px] font-semibold text-destructive">Hidden from the public.</p>}
      {selected.timing && (
        <p className="max-w-[65ch] text-[15px] text-muted-foreground">
          {selected.timing === 'hand' ? 'Hand timing.' : 'F.A.T. (electronic timing). The link to the timing system is still being built, so for now type its times below.'}
        </p>
      )}
    </div>
  )

  const heatTable = () => {
    if (!h) return null
    const places = placeResults(h.results, kind)
    const resultOf = new Map(h.results.map((r) => [r.entryId, r]))
    const attempts = (attemptRows ?? []).filter((x) => x.heat_id === h.id)
    const extraOf = new Map(h.extras.map((x) => [x.entry_id, x]))
    const lastChange = h.results.map((r) => r.createdAt).sort().at(-1)
    const heights = [...new Set([...h.barHeights, ...attempts.flatMap((x) => (x.height ? [x.height] : []))])].sort((a, b) => a - b)
    const rows: HeatRow[] = h.assigned.map((a) => {
      const e = entryOf.get(a.entry_id)
      const r = resultOf.get(a.entry_id)
      const bests = bestsOf.get(a.entry_id)
      const place = places.get(a.entry_id) ?? null
      const own = attempts.filter((x) => x.entry_id === a.entry_id)
      const triesAt = (height: number) => own.find((x) => x.height === height)?.outcome ?? null
      return {
        entryId: a.entry_id,
        position: a.position,
        bib: e?.athlete_id ? (bibOf.get(e.athlete_id) ?? null) : null,
        name: athleteName(a.entry_id),
        detail: e?.who.detail ?? 'No club',
        countryCode: e?.who.countryCode ?? null,
        photo: e?.athlete_id ? photos.get(e.athlete_id) : undefined,
        sex: e?.who.sex,
        pb: showBest(bests?.pb ?? null),
        sb: bests?.sb === bests?.pb ? null : showBest(bests?.sb ?? null),
        best: newBest(a.entry_id, r, h.wind),
        record: recordOf.get(a.entry_id) ?? null,
        scratched: e?.status === 'scratched',
        status: r?.status ?? null,
        mark: r && r.mark !== null ? formatMark(r.mark, kind, { exact: true }) : '',
        shown: r ? showMark(r.status, r.mark) : '',
        note: r?.note ?? '',
        place,
        qualifier: qualification.marks.get(a.entry_id) ?? null,
        advance: extraOf.get(a.entry_id)?.advance ?? '',
        reaction: formatReaction(extraOf.get(a.entry_id)?.reaction),
        cm: r?.mark ?? null,
        inFinal: h.assigned.length <= FINALISTS || (place !== null && place <= FINALISTS),
        out: fieldMode === 'height' && failuresInARow(heights.map(triesAt)) >= 3,
        boxes:
          fieldMode === 'height'
            ? heights.map((height) => ({ name: `h:${height}`, label: formatMark(height, 'height'), mark: triesAt(height) ?? '', wind: '', best: null }))
            : fieldMode === 'distance'
              ? Array.from({ length: MAX_ATTEMPTS }, (_, i) => {
                  const x = own.find((y) => y.attempt_no === i + 1)
                  const attempt = x ? { outcome: x.outcome as Attempt['outcome'], mark: x.mark, wind: null } : null
                  return { name: `a${i + 1}`, label: String(i + 1), mark: attemptText(attempt, { ascii: true }), wind: windInput(x?.wind ?? null), best: x ? bestLabel(x.mark, bests, 'distance', (x.wind ?? 0) > WIND_LIMIT) : null }
                })
              : [],
      }
    })
    const changes = (history ?? []).filter((x) => x.heat_id === h.id && x.revision_no > 1)
    const withdrawn = h.approvals.filter((a) => a.revoked_at)
    return (
      <>
        <HeatTable
          key={h.id}
          competitionId={c.id}
          heatId={h.id}
          rows={rows}
          kind={kind}
          road={road}
          byAttempts={fieldMode !== null}
          statuses={statusesFor(kind)}
          placeWord={placeWord}
          unitWord={unitWord}
          wind={heatWind ? windInput(h.wind) : null}
          attemptWind={athleteWind}
          advances={roundAdvances(selected.kind)}
          reactions={kind === 'time' && selected.def.uses_lanes}
          heights={fieldMode === 'height' ? h.barHeights.map((b) => formatMark(b, 'height')).join(' ') : null}
          finished={h.official}
          finishedNote={h.approval && `Finished by ${who(h.approval.approved_by)}, ${formatCompetitionTime(h.approval.approved_at, c.timezone)}. These results are official.`}
          canEnter={canEnterResults}
          canFinish={canApprove}
          canManage={canManage}
          twoPeople={twoPeople}
          event={{ id: selected.eventId, hidden: eventRow?.hidden ?? false }}
          links={{ scoreboard: `/scoreboard/${c.id}?round=${selected.id}&heat=${h.number}`, print: `${path}/print?round=${selected.id}`, startList: `/competitions/${c.id}/start-lists?round=${selected.id}` }}
          heading={heading}
          lastChange={lastChange ? `Last change ${formatCompetitionTime(lastChange, c.timezone)}.` : ''}
        />
        {(changes.length > 0 || withdrawn.length > 0) && (
          <details className="mt-5">
            <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium text-sprint-deep">Changes ({changes.length + withdrawn.length})</summary>
            <ul className="mt-2 grid gap-2 border-l-2 border-border pl-4 text-[15px]">
              {changes.map((x) => {
                const before = history?.find((y) => y.heat_id === h.id && y.entry_id === x.entry_id && y.revision_no === x.revision_no - 1)
                return (
                  <li key={`${x.entry_id}-${x.revision_no}`}>
                    <span className="font-semibold text-night">{athleteName(x.entry_id)}</span>:{' '}
                    <span className="tabular-nums">
                      {before ? showChange(before.status, before.mark) : '–'} to {showChange(x.status, x.mark)}
                    </span>
                    , by {who(x.created_by)}, {formatCompetitionTime(x.created_at, c.timezone)}
                    {x.reason && <span className="text-muted-foreground">. {x.reason}</span>}
                  </li>
                )
              })}
              {withdrawn.map((a) => (
                <li key={a.id}>
                  <span className="font-semibold text-night">Reopened</span> by {who(a.revoked_by)}, {formatCompetitionTime(a.revoked_at!, c.timezone)}
                  <span className="text-muted-foreground">. {a.revoke_reason}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </>
    )
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {header}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-8">
        <RaceList
          competitionId={c.id}
          events={raceEvents}
          days={days}
          current={`${selected.id}:${h ? h.number : showSummary ? 'summary' : ''}`}
          currentLabel={`${selected.label}, ${part}`}
        />

        <div className="min-w-0">
          {heats.length === 0 ? (
            <>
              {heading}
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                There is no start list for this round yet.{' '}
                <Link href={`/competitions/${c.id}/start-lists?round=${selected.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Seed the start list first.
                </Link>
              </p>
            </>
          ) : showSummary ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                {heading}
                <Button asChild variant="outline">
                  <Link href={`${path}/print?round=${selected.id}`}>Print or save as PDF</Link>
                </Button>
              </div>
              <div className="mt-4">
                {summary.length > 0 ? (
                  <RoundSummary sex={selected.sex} athletes={summary} unitWord={unitWord} kind={kind} road={road} official={allOfficial} relay={selected.def.category === 'relay'} />
                ) : (
                  <p className="text-muted-foreground">No results yet. Open a {unitWord.toLowerCase()} in the list to enter them, and everyone is ranked together here.</p>
                )}
              </div>
            </>
          ) : (
            heatTable()
          )}

          {allOfficial && nextRound && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg bg-ice px-5 py-4">
              <p className="max-w-[60ch] text-[16px] text-night">
                <span className="font-semibold">This round is finished.</span> {qualification.ranking.length} {qualification.ranking.length === 1 ? 'athlete goes' : 'athletes go'} through to the{' '}
                {ROUND_LABEL[nextRound.kind].toLowerCase()}.
              </p>
              {canManage && (
                <Button asChild>
                  <Link href={`/competitions/${c.id}/start-lists?round=${nextRound.id}`}>Seed the {ROUND_LABEL[nextRound.kind].toLowerCase()}</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
