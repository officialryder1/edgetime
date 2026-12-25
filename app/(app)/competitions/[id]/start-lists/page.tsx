import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { clearStartList, removeFromStartList } from '@/app/(app)/competitions/start-list-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { EventFacts } from '@/components/competitions/event-facts'
import { RoundPicker } from '@/components/competitions/round-picker'
import { AddToStartListForm, MoveForm, SeedForm, type Unit } from '@/components/competitions/start-list-forms'
import { PageHeading } from '@/components/site/page-heading'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { Flag } from '@/components/ui/flag'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { athletePhotos } from '@/lib/photos'
import { entrant } from '@/lib/entrants'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { ROUND_LABEL } from '@/lib/events'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { formatMark, type ResultKind } from '@/lib/results'
import { loadRounds, unitOf } from '@/lib/rounds'
import { suggestHeats } from '@/lib/seeding'
import { cn } from '@/lib/utils'
import { eventAthleteSex, nameColor } from '@/lib/athletes'

export const metadata: Metadata = { title: 'Start lists — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  cleared: { tone: 'success', text: 'Start list cleared.' },
  removed: { tone: 'success', text: 'Taken off the start list. The entry itself stays.' },
  locked: { tone: 'error', text: 'That heat has results, so its start list is locked.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

export default async function StartListsPage({ params, searchParams }: PageProps<'/competitions/[id]/start-lists'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/start-lists`)
  if (!isStaff) notFound()

  const rounds = await loadRounds(supabase, c.id)

  const ids = rounds.map((r) => r.id)
  const { data: placedRows } = ids.length
    ? await supabase.from('heat_assignments').select('event_round_id').in('event_round_id', ids)
    : { data: [] }
  const placedCount = new Map<string, number>()
  for (const p of placedRows ?? []) placedCount.set(p.event_round_id, (placedCount.get(p.event_round_id) ?? 0) + 1)

  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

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
      <CompetitionTabs id={c.id} current="start-lists" staff={isStaff} manage={canManage} />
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

  const when = (iso: string | null) => (iso ? `${formatCompetitionDay(iso, c.timezone)}, ${formatCompetitionTime(iso, c.timezone)}` : 'Time not set')
  const shortWhen = (iso: string | null) => (iso ? formatCompetitionTime(iso, c.timezone) : 'No time')
  const usesLanes = selected.def.uses_lanes
  const unit: Unit = unitOf(selected)
  const unitWord = unit === 'heat' ? 'Heat' : 'Group'
  const placeWord = usesLanes ? 'Lane' : 'Order'
  // Relays seed teams; every other event seeds athletes.
  const [one, many] = selected.def.category === 'relay' ? ['team', 'teams'] : ['athlete', 'athletes']

  const previousRound = selected.previous ? rounds.find((r) => r.id === selected.previous!.id) : undefined
  const [{ data: heatRows }, { data: entries }, { data: bibs }, thisRound, prevRound, { data: bestRows }, photos] = await Promise.all([
    supabase
      .from('heats')
      .select('id, number, lanes, starts_at, heat_assignments(id, position, entry_id)')
      .eq('event_round_id', selected.id)
      .order('number'),
    supabase
      .from('entries')
      .select('id, status, entry_mark, athlete_id, team_name, athletes(first_name, last_name, sex, country_code, clubs(name, short_name)), relay_members(leg, athletes(first_name, last_name))')
      .eq('competition_event_id', selected.eventId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    loadRoundResults(supabase, selected.id),
    previousRound ? loadRoundResults(supabase, previousRound.id) : Promise.resolve([]),
    supabase.rpc('round_bests', { p_round: selected.id }),
    athletePhotos(supabase, org.id),
  ])
  // A heat with results keeps its start list; the database refuses changes too.
  const locked = thisRound.some((h) => h.hasResults)
  const editable = canManage && !locked
  const hasRules = Boolean(previousRound && (previousRound.advanceByPlace || previousRound.advanceByTime))
  const prevOfficial = prevRound.length > 0 && prevRound.every((h) => h.official)
  const kind = selected.def.result_type as ResultKind
  const prevQualification =
    previousRound && prevOfficial ? roundQualification(prevRound, kind, previousRound.advanceByPlace, previousRound.advanceByTime) : null
  const qualifiers = prevQualification?.ranking.length ?? 0
  // In later rounds the figure beside each athlete is how they got there: their result and Q or q.
  const prevResult = new Map(prevRound.flatMap((h) => h.results).map((r) => [r.entryId, r]))
  const markShown = (entryId: string, entryMark: string | null, short: boolean) => {
    if (selected.isFirst) return entryMark ?? (short ? 'no mark' : 'No mark')
    const r = prevResult.get(entryId)
    if (!r || r.mark === null) return '—'
    const q = prevQualification?.marks.get(entryId)
    return `${formatMark(r.mark, kind, { road: selected.def.road_race_profile })}${q ? ` ${q}` : ''}${short ? ` in ${prevLabel}` : ''}`
  }
  const bestsOf = new Map((bestRows ?? []).map((b) => [b.entry_id, b]))
  const bestsShown = (entryId: string) => {
    const b = bestsOf.get(entryId)
    const f = (m: number | null) => (m === null ? null : formatMark(m, kind, { road: selected.def.road_race_profile }))
    return [b && f(b.pb) && `PB ${f(b.pb)}`, b && b.sb !== b.pb && f(b.sb) && `SB ${f(b.sb)}`].filter((t): t is string => Boolean(t))
  }
  const prevLabel = previousRound ? ROUND_LABEL[previousRound.kind].toLowerCase() : 'round before'

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const entryOf = new Map((entries ?? []).flatMap((e) => {
    const who = entrant(e)
    return who ? [[e.id, { ...e, who }] as const] : []
  }))
  const heats = (heatRows ?? []).map((h) => ({
    ...h,
    rows: [...h.heat_assignments].sort((a, b) => a.position - b.position).flatMap((a) => {
      const e = entryOf.get(a.entry_id)
      return e ? [{ ...a, entry: e, name: e.who.name }] : []
    }),
  }))
  const placed = new Set(heats.flatMap((h) => h.rows.map((r) => r.entry_id)))
  const entered = (entries ?? []).filter((e) => e.status === 'entered')
  const scratched = (entries ?? []).length - entered.length
  const notPlaced = entered
    .flatMap((e) => {
      const who = entryOf.get(e.id)?.who
      return who && !placed.has(e.id) ? [{ id: e.id, sex: who.sex, label: `${who.name}${e.entry_mark ? ` (${e.entry_mark})` : ''}` }] : []
    })
    .sort((a, b) => a.label.localeCompare(b.label))
  const heatOptions = heats.map((h) => ({ id: h.id, number: h.number }))
  const hasList = heats.length > 0
  const defaultLaneDraw = selected.kind === 'final' || selected.kind === 'final_b' ? 'ranked' : 'lot'

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {header}

      <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
        <RoundPicker
          rounds={rounds.map((r) => ({ id: r.id, kind: r.kind, label: r.label, time: shortWhen(r.startsAt) }))}
          selectedId={selected.id}
          path={`/competitions/${c.id}/start-lists`}
          aside={(rid) => placedCount.get(rid) || '—'}
        />

        <div className="min-w-0">
          <h2 className="border-b-2 border-sprint pb-2 text-[24px] font-bold italic leading-tight">
            <GenderText>{selected.label}</GenderText>
            <span className="block text-[16px] font-semibold not-italic text-muted-foreground">
              {ROUND_LABEL[selected.kind]}, {when(selected.startsAt)}
            </span>
          </h2>
          <EventFacts {...selected.facts} className="mt-2 text-[15px]" />
          {hasList && (
            <p className="mt-2">
              <Link href={`/competitions/${c.id}/start-lists/print?round=${selected.id}`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                Print this start list (PDF)
              </Link>
              <span className="mx-2 text-muted-foreground" aria-hidden>·</span>
              <Link href={`/competitions/${c.id}/start-lists/print?round=all`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                Print all start lists
              </Link>
            </p>
          )}

          {!hasList && !canManage ? (
            <p className="mt-4 max-w-[60ch] text-muted-foreground">There is no start list for this round yet. Only the meet’s managers change the start lists.</p>
          ) : !selected.isFirst && !hasList ? (
            !hasRules ? (
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                This round fills from the results of the {prevLabel}, but the {prevLabel} has no rule for who goes through.{' '}
                <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Set Q and q on the Events page.
                </Link>
              </p>
            ) : !prevOfficial ? (
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                This round fills from the results of the {prevLabel} once every heat is official.{' '}
                <Link href={`/competitions/${c.id}/results?round=${previousRound!.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Go to the {prevLabel} results.
                </Link>
              </p>
            ) : (
              <section aria-labelledby="seed" className="mt-6">
                <h3 id="seed" className="text-[20px] font-bold italic text-night">
                  Seed from the results of the {prevLabel}
                </h3>
                <p className="mb-5 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                  {qualifiers} {qualifiers === 1 ? 'athlete goes' : 'athletes go'} through: those through on place (Q) are ranked by place then
                  mark, then those through on {selected.def.result_type === 'time' ? 'time' : 'mark'} (q). They are spread across{' '}
                  {unit === 'heat' ? 'heats' : 'groups'} so each is equally strong.
                  {usesLanes && ' With “Best in lanes 3–6” the four best of each heat are drawn into the middle lanes.'}
                </p>
                <SeedForm
                  competitionId={c.id}
                  roundId={selected.id}
                  usesLanes={usesLanes}
                  unit={unit}
                  defaultHeats={suggestHeats(qualifiers, usesLanes ? 8 : null)}
                  defaultLaneDraw={defaultLaneDraw}
                  submitLabel="Seed start list"
                  from="results"
                />
              </section>
            )
          ) : !hasList ? (
            entered.length === 0 ? (
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                Nobody is entered yet.{' '}
                <Link href={`/competitions/${c.id}/entries?event=${selected.eventId}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Enter athletes in this event.
                </Link>
              </p>
            ) : (
              <section aria-labelledby="seed" className="mt-6">
                <h3 id="seed" className="text-[20px] font-bold italic text-night">
                  Seed the start list
                </h3>
                <p className="mb-5 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                  {entered.length} {entered.length === 1 ? `${one} is` : `${many} are`} entered
                  {scratched > 0 && `; ${scratched} scratched ${scratched === 1 ? 'is' : 'are'} left out`}. Athletes are ranked by entry
                  mark and spread across {unit === 'heat' ? 'heats' : 'groups'} so each is equally strong; those without a mark are drawn by lot.
                  {usesLanes
                    ? ' With “Best in lanes 3–6” the four fastest of each heat are drawn into the middle lanes, as in a final.'
                    : ` The ${unit === 'heat' ? 'running' : 'competing'} order is drawn by lot.`}
                </p>
                <SeedForm
                  competitionId={c.id}
                  roundId={selected.id}
                  usesLanes={usesLanes}
                  unit={unit}
                  defaultHeats={suggestHeats(entered.length, usesLanes ? 8 : null)}
                  defaultLaneDraw={defaultLaneDraw}
                  submitLabel="Seed start list"
                />
              </section>
            )
          ) : (
            <>
              {heats.map((h) => (
                <section key={h.id} aria-labelledby={`heat-${h.number}`} className="mt-8">
                  <h3 id={`heat-${h.number}`} className="flex items-baseline gap-3 text-[20px] font-bold italic text-night">
                    {unitWord} {h.number}
                    <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">
                      {h.rows.length} {h.rows.length === 1 ? one : many}
                      {h.lanes ? `, ${h.lanes} lanes` : ''}
                      {h.starts_at && `, ${formatCompetitionTime(h.starts_at, c.timezone)}`}
                    </span>
                  </h3>
                  <ol className="mt-3 divide-y divide-border border-y border-border">
                    {h.rows.map((r) => {
                      const out = r.entry.status === 'scratched'
                      const bib = r.entry.athlete_id ? bibOf.get(r.entry.athlete_id) : undefined
                      return (
                        <li
                          key={r.id}
                          className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 gap-y-2 py-3 xl:grid-cols-[3rem_3.5rem_minmax(0,1fr)_4.5rem_auto_auto] xl:items-center"
                        >
                          <span
                            aria-label={`${placeWord} ${r.position}`}
                            className="flex h-11 w-11 items-center justify-center rounded-sm bg-night font-display text-[22px] font-bold tabular-nums text-white"
                          >
                            {r.position}
                          </span>
                          <span className="hidden font-display text-[18px] font-bold tabular-nums text-night xl:block">
                            {bib ?? <span className="text-muted-foreground">—</span>}
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 font-semibold text-night">
                              <Avatar src={r.entry.athlete_id ? photos.get(r.entry.athlete_id) : undefined} name={r.name} className="size-8 text-[13px]" />
                              <Flag code={r.entry.who.countryCode} />
                              <span className={cn('truncate', nameColor(r.entry.who.sex), out && 'line-through')}>{r.name}</span>
                              {bestsShown(r.entry_id).map((t) => (
                                <span key={t} className="shrink-0 text-[13px] font-medium tabular-nums text-muted-foreground">
                                  {t}
                                </span>
                              ))}
                            </span>
                            <span className="block truncate text-[15px] text-muted-foreground">
                              <span className="xl:hidden">{bib ? `Bib ${bib}, ` : ''}</span>
                              <span className={r.entry.team_name ? nameColor(eventAthleteSex(selected.sex)) : undefined}>{r.entry.who.detail ?? 'No club'}</span>
                              <span className="xl:hidden">, {markShown(r.entry_id, r.entry.entry_mark, true)}</span>
                              {out && <span className="ml-2 font-semibold text-destructive">Scratched</span>}
                            </span>
                          </span>
                          <span className="hidden text-[15px] tabular-nums text-muted-foreground xl:block">
                            {markShown(r.entry_id, r.entry.entry_mark, false)}
                          </span>
                          {editable && (
                          <div className="col-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 xl:contents">
                            <MoveForm
                              competitionId={c.id}
                              id={r.id}
                              heats={heatOptions}
                              heatId={h.id}
                              position={r.position}
                              usesLanes={usesLanes}
                              unit={unit}
                              label={r.name}
                            />
                            <ConfirmAction
                              action={removeFromStartList}
                              fields={{ id: r.id, competition_id: c.id, round_id: selected.id }}
                              label="Take off"
                              question="Take off?"
                              confirmLabel="Yes, take off"
                              pendingLabel="Taking off…"
                              summary={`${r.name} from ${unitWord.toLowerCase()} ${h.number}`}
                            />
                          </div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                </section>
              ))}
              {locked ? (
                <p className="mt-4 max-w-[65ch] text-[15px] text-muted-foreground">
                  Results have been entered for this round, so its start list is locked.{' '}
                  <Link href={`/competitions/${c.id}/results?round=${selected.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                    See the results.
                  </Link>
                </p>
              ) : !canManage ? (
                <p className="mt-3 text-sm text-muted-foreground">Only the meet’s managers change the start lists.</p>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  To move an athlete, change the {heats.length > 1 ? `${unitWord.toLowerCase()} or ` : ''}
                  {placeWord.toLowerCase()} and press Move. If the place is taken, the two athletes swap.
                </p>
              )}

              {editable && selected.isFirst && notPlaced.length > 0 && (
                <section aria-labelledby="late" className="mt-12">
                  <h3 id="late" className="text-[20px] font-bold italic text-night">
                    Entered but not on the start list
                  </h3>
                  <p className="mb-4 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                    {notPlaced.length} {notPlaced.length === 1 ? one : many}, usually late entries.{' '}
                    {usesLanes ? 'Each goes into the free lane nearest the middle.' : 'Each goes to the end of the order.'}
                  </p>
                  <AddToStartListForm competitionId={c.id} roundId={selected.id} candidates={notPlaced} heats={heatOptions} unit={unit} />
                </section>
              )}

              {editable && (selected.isFirst || prevOfficial) && (
                <details className="group mt-12 rounded-md border border-border p-5">
                  <summary className="cursor-pointer text-[17px] font-bold italic text-night marker:text-sprint-deep">Seed again</summary>
                  <p className="mb-5 mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
                    Replaces this start list, including any changes made by hand, with a new seeding of{' '}
                    {selected.isFirst
                      ? `the ${entered.length} entered ${entered.length === 1 ? one : many}`
                      : `the ${qualifiers} qualifiers from the ${prevLabel}`}
                    .
                  </p>
                  <SeedForm
                    competitionId={c.id}
                    roundId={selected.id}
                    usesLanes={usesLanes}
                    unit={unit}
                    defaultHeats={heats.length}
                    defaultLaneDraw={defaultLaneDraw}
                    defaultLanes={heats[0]?.lanes ?? 8}
                    submitLabel="Seed again"
                    from={selected.isFirst ? 'entries' : 'results'}
                  />
                </details>
              )}
              {editable && (
              <div className="mt-6">
                <ConfirmAction
                  action={clearStartList}
                  fields={{ competition_id: c.id, round_id: selected.id }}
                  label="Clear this start list"
                  question="Clear it?"
                  confirmLabel="Yes, clear it"
                  pendingLabel="Clearing…"
                  summary={`the start list of ${selected.label}, ${ROUND_LABEL[selected.kind]}`}
                />
              </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}
