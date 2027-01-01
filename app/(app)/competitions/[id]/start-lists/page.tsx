import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { EventFacts } from '@/components/competitions/event-facts'
import { Qualifiers } from '@/components/competitions/qualifiers'
import { RaceList } from '@/components/competitions/race-list'
import { SeedForm, type Unit } from '@/components/competitions/start-list-forms'
import { StartTable, type StartRow, type Unplaced } from '@/components/competitions/start-table'
import { PageHeading } from '@/components/site/page-heading'
import { GenderText } from '@/components/ui/gender-text'
import { allRows } from '@/lib/all-rows'
import { loadBibs } from '@/lib/bibs'
import { athletePhotos } from '@/lib/photos'
import { entrant } from '@/lib/entrants'
import { checkMark } from '@/lib/check-in'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { heatName, raceEvents } from '@/lib/race-events'
import { formatMark, type ResultKind } from '@/lib/results'
import { loadRounds, unitOf } from '@/lib/rounds'
import { circleOf, laneGroups, onWater, seedsByTime, sharesLanes, suggestHeats, trackOf } from '@/lib/seeding'

export const metadata: Metadata = { title: 'Start lists — EdgeTime' }

export default async function StartListsPage({ params, searchParams }: PageProps<'/competitions/[id]/start-lists'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/start-lists`)
  if (!isStaff) notFound()

  // Nobody competes in the overall points of a decathlon, so they have no start list.
  const rounds = (await loadRounds(supabase, c.id)).filter((r) => !r.overall)

  const ids = rounds.map((r) => r.id)
  const [allHeats, activeApprovals] = ids.length
    ? await Promise.all([
        allRows((from, to) => supabase.from('heats').select('id, event_round_id, number, starts_at').in('event_round_id', ids).order('number').order('id').range(from, to)),
        allRows((from, to) => supabase.from('heat_approvals').select('heat_id').in('event_round_id', ids).is('revoked_at', null).order('id').range(from, to)),
      ])
    : [[], []]

  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]

  const header = (
    <>
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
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
  const usesLanes = selected.def.uses_lanes
  const shares = sharesLanes(selected.def)
  const unit: Unit = unitOf(selected)
  const unitWord = unit === 'heat' ? 'Heat' : 'Group'
  const placeWord = usesLanes ? 'Lane' : 'Order'
  // Relays seed teams; every other event seeds athletes.
  const relay = selected.def.category === 'relay'
  const [one, many] = relay ? ['team', 'teams'] : ['athlete', 'athletes']

  const previousRound = selected.previous ? rounds.find((r) => r.id === selected.previous!.id) : undefined
  const [{ data: heatRows }, entries, bibOf, thisRound, prevRound, bestRows, photos, { data: eventRow }, { data: setting }, { data: standing }] = await Promise.all([
    supabase
      .from('heats')
      .select('id, number, lanes, starts_at, heat_assignments(id, position, entry_id)')
      .eq('event_round_id', selected.id)
      .order('number'),
    allRows((from, to) =>
      supabase
        .from('entries')
        .select('id, status, entry_mark, start_note, checked_in_at, absent_at, athlete_id, team_name, athletes(first_name, last_name, sex, country_code, clubs(name, short_name)), relay_members(leg, athletes(first_name, last_name))')
        .eq('competition_event_id', selected.eventId)
        .order('id')
        .range(from, to),
    ),
    loadBibs(supabase, c.id),
    loadRoundResults(supabase, selected.id),
    previousRound ? loadRoundResults(supabase, previousRound.id) : Promise.resolve([]),
    allRows((from, to) => supabase.rpc('round_bests', { p_round: selected.id }).order('entry_id').range(from, to)),
    athletePhotos(supabase, org.id),
    supabase.from('competition_events').select('hidden').eq('id', selected.eventId).maybeSingle(),
    supabase.from('competitions').select('check_in').eq('id', c.id).maybeSingle(),
    selected.part !== null ? supabase.rpc('combined_results', { p_event: selected.eventId }) : { data: [] },
  ])
  // In a decathlon the figure beside each athlete is their points so far; whoever missed an earlier event is out.
  const outIds = new Set((standing ?? []).filter((r) => r.overall === 'dns' || r.overall === 'dnf').map((r) => r.entry_id))
  const isOut = (entryId: string) => outIds.has(entryId)
  // A heat with results keeps its start list; the database refuses changes too.
  const locked = thisRound.some((h) => h.hasResults)
  const hasRules = Boolean(previousRound && (previousRound.advanceByPlace || previousRound.advanceByTime))
  const prevOfficial = prevRound.length > 0 && prevRound.every((h) => h.official)
  const kind = selected.def.result_type as ResultKind
  const road = selected.def.road_race_profile
  const prevQualification =
    previousRound && prevOfficial ? roundQualification(prevRound, kind, previousRound.advanceByPlace, previousRound.advanceByTime) : null
  const qualifiers = prevQualification?.ranking.length ?? 0
  // In later rounds the figure beside each athlete is how they got there: their result and Q or q.
  const prevResult = new Map(prevRound.flatMap((h) => h.results).map((r) => [r.entryId, r]))
  const through = (entryId: string) => {
    if (selected.part !== null) {
      const before = (standing ?? []).filter((r) => r.entry_id === entryId && r.part < selected.part! && r.status)
      return before.length ? String(before.reduce((sum, r) => sum + (r.points ?? 0), 0)) : ''
    }
    const r = prevResult.get(entryId)
    if (!r || r.mark === null) return ''
    const q = prevQualification?.marks.get(entryId)
    return `${formatMark(r.mark, kind, { road })}${q ? ` ${q}` : ''}`
  }
  const bestsOf = new Map(bestRows.map((b) => [b.entry_id, b]))
  const best = (mark: number | null | undefined) => (mark == null ? '' : formatMark(mark, kind, { exact: !road, road }))
  const prevLabel = previousRound ? previousRound.name.toLowerCase() : 'round before'

  const entryOf = new Map(entries.flatMap((e) => {
    const who = entrant(e)
    return who ? [[e.id, { ...e, who }] as const] : []
  }))
  const heats = heatRows ?? []
  const person = (e: NonNullable<ReturnType<typeof entryOf.get>>) => ({
    entryId: e.id,
    name: e.who.name,
    detail: e.who.detail ?? 'No club',
    countryCode: e.who.countryCode,
    photo: e.athlete_id ? photos.get(e.athlete_id) : undefined,
    sex: e.who.sex,
    checkIn: checkMark(e),
  })
  const startRows: StartRow[] = heats.flatMap((h) =>
    [...h.heat_assignments]
      .sort((a, b) => a.position - b.position)
      .flatMap((a) => {
        const e = entryOf.get(a.entry_id)
        const bests = bestsOf.get(a.entry_id)
        return e
          ? [
              {
                ...person(e),
                id: a.id,
                athleteId: e.athlete_id,
                heatId: h.id,
                heatNumber: h.number,
                position: a.position,
                bib: e.athlete_id ? (bibOf.get(e.athlete_id) ?? null) : null,
                scratched: e.status === 'scratched',
                pb: best(bests?.pb),
                sb: best(bests?.sb),
                pbValue: bests?.pb ?? null,
                seed: e.entry_mark ?? '',
                note: e.start_note ?? '',
                through: through(a.entry_id),
              },
            ]
          : []
      }),
  )
  const placed = new Set(startRows.map((r) => r.entryId))
  const entered = entries.filter((e) => e.status === 'entered')
  const scratched = entries.length - entered.length
  const absent = entered.filter((e) => e.absent_at).length
  const out = entered.filter((e) => isOut(e.id)).length
  // As seedFirstRound picks them.
  const toSeed = entered.filter((e) => (setting?.check_in ? e.checked_in_at : !e.absent_at) && !isOut(e.id)).length
  const unplaced: Unplaced[] = entered
    .flatMap((e) => {
      const known = entryOf.get(e.id)
      return known && !placed.has(e.id) ? [{ ...person(known), mark: selected.isFirst && selected.part === null ? (e.entry_mark ?? '') : isOut(e.id) ? 'Out' : through(e.id) }] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  const hasList = heats.length > 0
  // World Athletics: lanes by lot in a first round, a final without heats too; by rank after that. On water always by rank.
  const water = onWater(selected.def)
  const defaultLaneDraw = selected.isFirst && !water ? 'lot' : 'ranked'
  const laneRows = laneGroups(trackOf(selected.def), 8, 8)
  const byRank = water
    ? `By rank, the best of each heat get the middle lanes (${laneRows.flat().join(', ')} with eight lanes).`
    : `By rank, the best of each heat are drawn into the best lanes (${laneRows[0]!.join(', ')} on an eight-lane track).${shares ? ' With up to two in each lane, lower the number of heats: the outside lanes take the extra athletes, shown as 8.1 and 8.2.' : ''}`

  const circle = circleOf(selected.def)
  const spread = circle
    ? `The fastest swim in the last ${circle === 2 ? 'two' : 'three'} heats and the very fastest in the last one; slower swimmers go first.`
    : `They are spread across ${unit === 'heat' ? 'heats' : 'groups'} so each is equally strong, with clubmates apart where possible.`

  // Every heat together, or the one asked for.
  const asked = heats.find((h) => String(h.number) === query.heat)
  const oneHeat = asked ?? (heats.length === 1 ? heats[0] : undefined)
  const rows = oneHeat ? startRows.filter((r) => r.heatId === oneHeat.id) : startRows
  const part = heats.length > 1 ? (asked ? heatName(selected, unitWord, asked.number) : `${selected.name}, summary`) : selected.name
  const path = `/competitions/${c.id}`
  const { events, days } = raceEvents(rounds, allHeats, new Set(activeApprovals.map((a) => a.heat_id)), `${path}/start-lists`, c.timezone)
  const heading = (
    <div className="min-w-0">
      <h2 id="heat-title" className="text-[24px] font-bold italic leading-tight">
        <GenderText>{selected.label}</GenderText>
      </h2>
      <p className="text-[16px] font-semibold text-muted-foreground">
        {part}
        {hasList && ` (${rows.length})`}, {when(oneHeat?.starts_at ?? selected.startsAt)}
        {usesLanes && oneHeat?.lanes && `. ${oneHeat.lanes} lanes`}
      </p>
      <EventFacts {...selected.facts} className="text-[15px]" />
      {eventRow?.hidden && <p className="text-[15px] font-semibold text-destructive">Hidden from the public.</p>}
    </div>
  )

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {header}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-8">
        <RaceList
          competitionId={c.id}
          events={events}
          days={days}
          current={`${selected.id}:${oneHeat ? oneHeat.number : heats.length > 1 ? 'summary' : ''}`}
          currentLabel={`${selected.label}, ${part}`}
        />

        <div className="min-w-0">
          {!hasList && heading}

          {!hasList && !canManage ? (
            <p className="mt-4 max-w-[60ch] text-muted-foreground">There is no start list for this round yet. Only the organizer changes the start lists.</p>
          ) : !selected.isFirst && !hasList ? (
            !hasRules ? (
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                This round fills from the results of the {prevLabel}, but the {prevLabel} has no rule for who goes through.{' '}
                <Link href={`/competitions/${c.id}/schedule`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Set how many go through on the Schedule page.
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
                  {qualifiers} {qualifiers === 1 ? 'athlete goes' : 'athletes go'} through.{' '}
                  {water
                    ? 'They are ranked by their time in the round before.'
                    : seedsByTime(selected.def)
                      ? 'They are ranked by their best time, from the entry or an earlier round.'
                      : `Those through on place (Q) are ranked by place then mark, then those through on ${selected.def.result_type === 'time' ? 'time' : 'mark'} (q).`}{' '}
                  {spread}
                  {usesLanes && ` ${byRank}`}
                </p>
                <SeedForm
                  competitionId={c.id}
                  roundId={selected.id}
                  usesLanes={usesLanes}
                  unit={unit}
                  defaultHeats={suggestHeats(qualifiers, usesLanes ? 8 : null)}
                  defaultLaneDraw={defaultLaneDraw}
                  shares={shares}
                  submitLabel="Seed start list"
                  from="results"
                />
                <Qualifiers
                  roundName={selected.name}
                  markName={selected.def.result_type === 'time' ? 'Time' : 'Mark'}
                  rows={(prevQualification?.ranking ?? []).flatMap((entryId) => {
                    const e = entryOf.get(entryId)
                    const mark = prevResult.get(entryId)?.mark ?? null
                    return e ? [{ ...person(e), mark: mark === null ? '' : formatMark(mark, kind, { road }), q: prevQualification!.marks.get(entryId)!, scratched: e.status === 'scratched' }] : []
                  })}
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
                  {scratched > 0 && `; ${scratched} scratched ${scratched === 1 ? 'is' : 'are'} left out`}
                  {absent > 0 && `; ${absent} marked absent at check-in ${absent === 1 ? 'is' : 'are'} left out too`}
                  {out > 0 && `; ${out} did not start or finish an earlier event, so ${out === 1 ? 'is' : 'are'} left out too`}.
                  {setting?.check_in && ` Check-in is on, so only athletes marked here go in (${toSeed} so far).`}{' '}
                  {selected.part !== null
                    ? `Athletes are drawn by lot across ${unit === 'heat' ? 'heats' : 'groups'}; you can move anyone afterwards.`
                    : `Athletes are ranked by seed mark (or their season best or personal best); those without a mark come last, in an order drawn by lot. ${spread}`}
                  {selected.part !== null ? '' : usesLanes
                    ? ` ${water || selected.def.sport !== 'track_and_field' ? '' : 'Lanes are drawn by lot, as World Athletics does in a first round. '}${byRank}`
                    : ` The ${unit === 'heat' ? 'running' : 'competing'} order is drawn by lot.`}
                </p>
                <SeedForm
                  competitionId={c.id}
                  roundId={selected.id}
                  usesLanes={usesLanes}
                  unit={unit}
                  defaultHeats={suggestHeats(Math.max(toSeed, 1), usesLanes ? 8 : null)}
                  defaultLaneDraw={defaultLaneDraw}
                  shares={shares}
                  submitLabel="Seed start list"
                />
              </section>
            )
          ) : (
            <StartTable
              key={`${selected.id}:${oneHeat?.number ?? ''}`}
              competitionId={c.id}
              roundId={selected.id}
              rows={rows}
              heats={heats.map((h) => ({ id: h.id, number: h.number }))}
              oneHeat={Boolean(oneHeat)}
              unplaced={unplaced}
              kind={kind}
              road={road}
              relay={relay}
              placeWord={placeWord}
              shares={shares}
              unitWord={unitWord}
              previous={selected.isFirst ? null : prevLabel}
              soFar={selected.part !== null}
              canManage={canManage}
              hasResults={locked}
              event={{ id: selected.eventId, hidden: eventRow?.hidden ?? false }}
              links={{
                print: `${path}/start-lists/print?round=${selected.id}`,
                printAll: `${path}/start-lists/print?round=all`,
                scoreboard: `/scoreboard/${c.id}?round=${selected.id}${oneHeat ? `&heat=${oneHeat.number}` : ''}`,
                results: `${path}/results?round=${selected.id}${asked ? `&heat=${asked.number}` : ''}`,
                entries: `${path}/entries?event=${selected.eventId}`,
              }}
              heading={heading}
              seed={
                selected.isFirst || (prevOfficial && hasRules)
                  ? {
                      competitionId: c.id,
                      roundId: selected.id,
                      usesLanes,
                      unit,
                      defaultHeats: heats.length,
                      defaultLaneDraw,
                      defaultLanes: heats[0]?.lanes ?? 8,
                      shares,
                      defaultPerLane: startRows.some((r) => r.position % 1 > 0) ? 2 : 1,
                      submitLabel: 'Seed again',
                      from: selected.isFirst ? 'entries' : 'results',
                    }
                  : null
              }
            />
          )}
        </div>
      </div>
    </main>
  )
}
