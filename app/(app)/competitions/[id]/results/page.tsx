import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { approveHeat, setApprovalMode } from '@/app/(app)/competitions/result-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { BarHeightsForm, FieldAttempts, type FieldAthlete } from '@/components/competitions/field-forms'
import { ApproveButton, HeatResultsForm, WithdrawApprovalForm, type ResultRow } from '@/components/competitions/result-forms'
import { EventFacts } from '@/components/competitions/event-facts'
import { RoundPicker } from '@/components/competitions/round-picker'
import { RoundSummary } from '@/components/results/heat-board'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { GenderText } from '@/components/ui/gender-text'
import { athletePhotos } from '@/lib/photos'
import { entrant } from '@/lib/entrants'
import { getViewer } from '@/lib/auth/session'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { ROUND_LABEL, advanceRule } from '@/lib/events'
import { attemptText, failuresInARow, FINALISTS, MAX_ATTEMPTS, type Attempt } from '@/lib/field'
import { isRecordKind, roundRecordFlags, type RecordMark } from '@/lib/records'
import { roundSummary } from '@/lib/results-board'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { STATUS_LABEL, WIND_LIMIT, bestLabel, formatMark, placeResults, statusesFor, windInput, formatWind, type ResultKind } from '@/lib/results'
import { loadRounds, unitOf } from '@/lib/rounds'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Results — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  approved: { tone: 'success', text: 'Approved. These results are official.' },
  withdrawn: { tone: 'success', text: 'Approval withdrawn. The results are provisional again.' },
  'same-person': {
    tone: 'error',
    text: 'You entered results in this heat, so someone else must approve it. That is the two-person rule set for this competition.',
  },
  incomplete: { tone: 'error', text: 'Every athlete needs a result, or DNS, DNF, DQ or NM, before the heat can be approved.' },
  'already-official': { tone: 'error', text: 'Someone approved this heat a moment ago.' },
  'two-people': { tone: 'success', text: 'Two people are now needed: one enters results, another approves them.' },
  'one-person': { tone: 'success', text: 'One person may now enter and approve results.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition’s results.' },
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
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  // Rail figure: how many heats of each round are official.
  const ids = rounds.map((r) => r.id)
  const [{ data: heatCounts }, { data: activeApprovals }] = ids.length
    ? await Promise.all([
        supabase.from('heats').select('event_round_id').in('event_round_id', ids),
        supabase.from('heat_approvals').select('event_round_id').in('event_round_id', ids).is('revoked_at', null),
      ])
    : [{ data: [] }, { data: [] }]
  const tally = (rows: { event_round_id: string }[] | null) => {
    const m = new Map<string, number>()
    for (const r of rows ?? []) m.set(r.event_round_id, (m.get(r.event_round_id) ?? 0) + 1)
    return m
  }
  const heatsPerRound = tally(heatCounts)
  const officialPerRound = tally(activeApprovals)

  const header = (
    <>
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
  const { data: recordRows } = await supabase.from('competition_records').select('kind, mark').eq('competition_event_id', selected.eventId)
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
  const showMark = (status: string, mark: number | null) =>
    status === 'ok' && mark !== null ? formatMark(mark, kind, { road }) : STATUS_LABEL[status as keyof typeof STATUS_LABEL]

  // Attempt cards for one heat, in start-list order.
  const fieldAthletes = (h: (typeof heats)[number], rows: ResultRow[]): FieldAthlete[] => {
    const mine = (attemptRows ?? []).filter((x) => x.heat_id === h.id)
    const heights = [...new Set([...h.barHeights, ...mine.flatMap((x) => (x.height ? [x.height] : []))])].sort((a, b) => a - b)
    return rows
      .filter((r) => !r.scratched)
      .map((r) => {
        const own = mine.filter((x) => x.entry_id === r.entryId)
        const result = h.results.find((x) => x.entryId === r.entryId)
        const cellAt = (height: number) => own.find((x) => x.height === height)?.outcome ?? null
        return {
          entryId: r.entryId,
          position: r.position,
          name: r.name,
          club: r.club,
          countryCode: r.countryCode,
          photo: r.photo,
          sex: r.sex,
          result: result ? showMark(result.status, result.mark) : null,
          place: r.place,
          inFinal: rows.length <= FINALISTS || (r.place !== null && r.place <= FINALISTS),
          out: fieldMode === 'height' && failuresInARow(heights.map(cellAt)) >= 3,
          boxes:
            fieldMode === 'height'
              ? heights.map((height) => ({ name: `h:${height}`, label: formatMark(height, 'height'), value: cellAt(height) ?? '' }))
              : Array.from({ length: MAX_ATTEMPTS }, (_, i) => {
                  const x = own.find((y) => y.attempt_no === i + 1)
                  const a: Attempt | null = x ? { outcome: x.outcome as Attempt['outcome'], mark: x.mark, wind: x.wind } : null
                  return { name: `a${i + 1}`, label: String(i + 1), value: attemptText(a, { ascii: true }) }
                }),
        }
      })
  }
  const when = (iso: string | null) => (iso ? `${formatCompetitionDay(iso, c.timezone)}, ${formatCompetitionTime(iso, c.timezone)}` : 'Time not set')
  const shortWhen = (iso: string | null) => (iso ? formatCompetitionTime(iso, c.timezone) : 'No time')
  const officialCount = heats.filter((h) => h.official).length
  const allOfficial = heats.length > 0 && officialCount === heats.length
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

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {header}

      <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
        <RoundPicker
          rounds={rounds.map((r) => ({ id: r.id, kind: r.kind, label: r.label, time: shortWhen(r.startsAt) }))}
          selectedId={selected.id}
          path={`/competitions/${c.id}/results`}
          aside={(rid) => {
            const total = heatsPerRound.get(rid) ?? 0
            if (total === 0) return '—'
            const done = officialPerRound.get(rid) ?? 0
            return (
              <span className={done === total ? 'text-sprint-deep' : undefined} title={`${done} of ${total} official`}>
                {done}/{total}
              </span>
            )
          }}
        />

        <div className="min-w-0">
          <h2 className="border-b-2 border-sprint pb-2 text-[24px] font-bold italic leading-tight">
            <GenderText>{selected.label}</GenderText>
            <span className="block text-[16px] font-semibold not-italic text-muted-foreground">
              {ROUND_LABEL[selected.kind]}, {when(selected.startsAt)}
            </span>
          </h2>
          <EventFacts {...selected.facts} className="mt-2 text-[15px]" />
          {selected.timing && (
            <p className="mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
              <span className="font-semibold text-night">{selected.timing === 'hand' ? 'Hand timing.' : 'F.A.T. (electronic timing).'}</span>{' '}
              {selected.timing === 'hand' ? 'Type each time below.' : 'The link to the timing system is still being built, so for now type its times below.'}
            </p>
          )}
          {heats.length > 0 && (
            <p className="mt-2">
              <Link href={`/competitions/${c.id}/results/print?round=${selected.id}`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                Print results
              </Link>
            </p>
          )}

          {heats.length === 0 ? (
            <p className="mt-4 max-w-[60ch] text-muted-foreground">
              There is no start list for this round yet.{' '}
              <Link href={`/competitions/${c.id}/start-lists?round=${selected.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                Seed the start list first.
              </Link>
            </p>
          ) : (
            <>
              <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
                {officialCount} of {heats.length} {heats.length === 1 ? unitWord.toLowerCase() : `${unitWord.toLowerCase()}s`} official.
                {rule && ` Through to the next round: ${rule}.`}
              </p>

              {heats.map((h) => {
                const places = placeResults(h.results, kind)
                const resultOf = new Map(h.results.map((r) => [r.entryId, r]))
                const rows: ResultRow[] = h.assigned.map((a) => {
                  const e = entryOf.get(a.entry_id)
                  const r = resultOf.get(a.entry_id)
                  return {
                    entryId: a.entry_id,
                    position: a.position,
                    bib: e?.athlete_id ? (bibOf.get(e.athlete_id) ?? null) : null,
                    name: athleteName(a.entry_id),
                    club: e?.who.detail ?? 'No club',
                    countryCode: e?.who.countryCode ?? null,
                    sex: e?.who.sex,
                    photo: e?.athlete_id ? photos.get(e.athlete_id) : undefined,
                    pb: showBest(bestsOf.get(a.entry_id)?.pb ?? null),
                    sb: bestsOf.get(a.entry_id)?.sb === bestsOf.get(a.entry_id)?.pb ? null : showBest(bestsOf.get(a.entry_id)?.sb ?? null),
                    best: newBest(a.entry_id, r, h.wind),
                    record: recordOf.get(a.entry_id) ?? null,
                    scratched: e?.status === 'scratched',
                    saved: r
                      ? {
                          status: r.status,
                          mark: r.mark !== null ? formatMark(r.mark, kind, { exact: true }) : '',
                          wind: windInput(r.wind),
                          note: r.note ?? '',
                        }
                      : null,
                    place: places.get(a.entry_id) ?? null,
                    qualifier: qualification.marks.get(a.entry_id) ?? null,
                  }
                })
                const entered = (history ?? []).filter((x) => x.heat_id === h.id)
                const mine = h.results.some((r) => r.createdBy === user?.id)
                const corrections = entered.filter((x) => x.revision_no > 1)
                const withdrawn = h.approvals.filter((a) => a.revoked_at)
                return (
                  <section key={h.id} aria-labelledby={`heat-${h.number}`} className="mt-10">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h3 id={`heat-${h.number}`} className="flex items-baseline gap-3 text-[20px] font-bold italic text-night">
                        {unitWord} {h.number}
                        {heatWind && h.wind !== null && (
                          <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">
                            wind {formatWind(h.wind)}
                          </span>
                        )}
                      </h3>
                      <HeatState official={h.official} started={h.hasResults} />
                    </div>

                    {fieldMode === 'height' && canEnterResults && (
                      <BarHeightsForm competitionId={c.id} heatId={h.id} heights={h.barHeights.map((b) => formatMark(b, 'height')).join(' ')} />
                    )}
                    {fieldMode && (
                      <FieldAttempts
                        competitionId={c.id}
                        heatId={h.id}
                        athletes={fieldAthletes(h, rows)}
                        vertical={fieldMode === 'height'}
                        windMeasured={athleteWind}
                        official={h.official}
                        readOnly={!canEnterResults}
                      />
                    )}

                    <HeatResultsForm
                      competitionId={c.id}
                      heatId={h.id}
                      rows={rows}
                      kind={kind}
                      statuses={statusesFor(kind)}
                      heatWind={heatWind ? windInput(h.wind) : undefined}
                      athleteWind={athleteWind}
                      official={h.official}
                      placeWord={placeWord}
                      readOnly={!canEnterResults}
                    />

                    <div className="mt-5 rounded-md border border-border bg-line px-5 py-4">
                      {h.official && h.approval ? (
                        <>
                          <p className="text-[15px] text-night">
                            <span className="font-semibold">Official.</span> Approved by {who(h.approval.approved_by)},{' '}
                            {formatCompetitionTime(h.approval.approved_at, c.timezone)}.
                          </p>
                          {canApprove && <WithdrawApprovalForm competitionId={c.id} roundId={selected.id} heatId={h.id} />}
                        </>
                      ) : !h.complete ? (
                        <p className="text-[15px] text-muted-foreground">
                          {h.missing} {h.missing === 1 ? 'athlete still needs' : 'athletes still need'} a result, or DNS, DNF, DQ or NM, before
                          this {unitWord.toLowerCase()} can be approved.
                        </p>
                      ) : !canApprove ? (
                        <p className="text-[15px] text-muted-foreground">
                          Ready to approve. A referee or one of the meet&rsquo;s managers makes these results official.
                        </p>
                      ) : twoPeople && mine ? (
                        <p className="text-[15px] text-muted-foreground">
                          Ready to approve. You entered results here, so another official approves them: the two-person rule set for this
                          competition.
                        </p>
                      ) : (
                        <form action={approveHeat} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <input type="hidden" name="competition_id" value={c.id} />
                          <input type="hidden" name="round_id" value={selected.id} />
                          <input type="hidden" name="heat_id" value={h.id} />
                          <ApproveButton />
                          <span className="text-[15px] text-muted-foreground">Approving makes these results official.</span>
                        </form>
                      )}
                    </div>

                    {(corrections.length > 0 || withdrawn.length > 0) && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep">
                          Changes ({corrections.length + withdrawn.length})
                        </summary>
                        <ul className="mt-3 grid gap-2 border-l-2 border-border pl-4 text-[15px]">
                          {corrections.map((x) => {
                            const before = entered.find((y) => y.entry_id === x.entry_id && y.revision_no === x.revision_no - 1)
                            return (
                              <li key={`${x.entry_id}-${x.revision_no}`}>
                                <span className="font-semibold text-night">{athleteName(x.entry_id)}</span>:{' '}
                                <span className="tabular-nums">
                                  {before ? showMark(before.status, before.mark) : '—'} to {showMark(x.status, x.mark)}
                                </span>
                                , by {who(x.created_by)}, {formatCompetitionTime(x.created_at, c.timezone)}
                                {x.reason && <span className="text-muted-foreground">. {x.reason}</span>}
                              </li>
                            )
                          })}
                          {withdrawn.map((a) => (
                            <li key={a.id}>
                              <span className="font-semibold text-night">Approval withdrawn</span> by {who(a.revoked_by)},{' '}
                              {formatCompetitionTime(a.revoked_at!, c.timezone)}
                              <span className="text-muted-foreground">. {a.revoke_reason}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </section>
                )
              })}

              {summary.length > 0 && (
                <div className="mt-12">
                  <RoundSummary
                    sex={selected.sex}
                    athletes={summary}
                    unitWord={unitWord}
                    kind={kind}
                    road={road}
                    official={allOfficial}
                    relay={selected.def.category === 'relay'}
                  />
                </div>
              )}

              {allOfficial && nextRound && (
                <div className="mt-10 border-l-[3px] border-sprint-deep bg-ice/60 px-5 py-4">
                  <p className="font-semibold text-night">Every {unitWord.toLowerCase()} is official.</p>
                  <p className="mt-1 text-[15px] text-muted-foreground">
                    {qualification.ranking.length} {qualification.ranking.length === 1 ? 'athlete goes' : 'athletes go'} through to the{' '}
                    {ROUND_LABEL[nextRound.kind].toLowerCase()}.
                  </p>
                  {canManage && (
                    <Button asChild className="mt-3">
                      <Link href={`/competitions/${c.id}/start-lists?round=${nextRound.id}`}>Seed the {ROUND_LABEL[nextRound.kind].toLowerCase()}</Link>
                    </Button>
                  )}
                </div>
              )}
            </>
          )}

          <section aria-labelledby="approval" className="mt-16 border-t border-border pt-6">
            <h3 id="approval" className="text-[18px] font-bold italic text-night">
              How results become official
            </h3>
            <p className="mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
              {twoPeople
                ? 'Two people: whoever enters results in a heat cannot approve it. Another manager or referee does. Every change is kept, and changing official results needs a reason.'
                : 'One person: whoever enters results may also approve them. Every change is still kept, and changing official results needs a reason.'}
            </p>
            {canManage && <form action={setApprovalMode} className="mt-3">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="round_id" value={selected.id} />
              <input type="hidden" name="two_person" value={twoPeople ? 'no' : 'yes'} />
              <Button type="submit" variant="outline" size="sm">
                {twoPeople ? 'Let one person approve' : 'Require two people'}
              </Button>
            </form>}
          </section>
        </div>
      </div>
    </main>
  )
}

function HeatState({ official, started }: { official: boolean; started: boolean }) {
  return (
    <span
      className={cn(
        'rounded-sm px-2 py-0.5 text-sm font-semibold',
        official ? 'bg-night text-amber' : started ? 'border border-night/30 text-night' : 'text-muted-foreground',
      )}
    >
      {official ? 'Official' : started ? 'Provisional' : 'No results yet'}
    </span>
  )
}
