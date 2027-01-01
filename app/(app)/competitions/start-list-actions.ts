'use server'

// Start lists of a competition's rounds. RLS allows these only to the competition's managers; the database
// also checks that every athlete belongs to the round's event and that lanes exist (20261217000000_start_lists).
import { revalidatePath } from 'next/cache'
import { setBib } from '@/app/(app)/competitions/entry-actions'
import type { Saved } from '@/app/(app)/competitions/result-actions'
import { allRows } from '@/lib/all-rows'
import { parseEntryMark } from '@/lib/athletes'
import { IDLE, saveErrorMessage, type FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { roundOrder } from '@/lib/events'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import { formatMark, parseMark, quickMark, type ResultKind } from '@/lib/results'
import { circleOf, MAX_LANES, nextFreePosition, onWater, rank, seed, seedRanking, seedsByTime, sharesLanes, trackOf, type LaneDraw } from '@/lib/seeding'
import { createClient } from '@/lib/supabase/server'

const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'
const LOCKED = 'Results have been entered for this round, so its start list can no longer change.'

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
}

function wholeNumber(raw: string): number | null {
  return /^\d{1,3}$/.test(raw) ? Number(raw) : null
}

/** Without a seed mark, the season best counts, then the personal best. */
function seedMark(e: { entry_mark: string | null; initial_pb: number | null; initial_sb: number | null }, def: { result_type: string; road_race_profile: boolean }) {
  const best = e.initial_sb ?? e.initial_pb
  return e.entry_mark ?? (best === null ? null : formatMark(best, def.result_type as ResultKind, { road: def.road_race_profile }))
}

/** Seeds the first round of an event from its entries, replacing any start list it had. */
export async function seedRound(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const values = { heats: text(form, 'heats'), lanes: text(form, 'lanes'), laneDraw: text(form, 'lane_draw'), perLane: text(form, 'per_lane') }
  if (!UUID.test(competitionId) || !UUID.test(roundId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: round } = await supabase
    .from('event_rounds')
    .select('id, kind, competition_event_id, part_definition:event_definitions(code, result_type, uses_lanes, category, distance_m, road_race_profile, sport), competition_events(competition_id, event_definitions(code, result_type, uses_lanes, category, distance_m, road_race_profile, sport), event_rounds(kind, part))')
    .eq('id', roundId)
    .maybeSingle()
  const event = round?.competition_events
  const def = round?.part_definition ?? event?.event_definitions
  if (!round || !event || !def || event.competition_id !== competitionId) return { status: 'error', message: NOT_ALLOWED, values }
  const part = round.kind === 'part'
  const first = Math.min(...event.event_rounds.map((r) => roundOrder(r.kind, r.part)))
  // Every event of a decathlon is seeded from the entries; its overall points have no start list.
  if (!part && roundOrder(round.kind) !== first) return { status: 'error', message: NOT_ALLOWED, values }

  const heats = wholeNumber(values.heats)
  const lanes = def.uses_lanes ? wholeNumber(values.lanes) : null
  if (heats === null) return { status: 'error', fieldErrors: { heats: 'Use a whole number.' }, values }
  if (def.uses_lanes && lanes === null) return { status: 'error', fieldErrors: { lanes: `Use a whole number from 1 to ${MAX_LANES}.` }, values }
  const laneDraw: LaneDraw = values.laneDraw === 'ranked' ? 'ranked' : 'lot'
  const perLane = sharesLanes(def) && values.perLane === '2' ? 2 : 1

  const { data: setting } = await supabase.from('competitions').select('check_in').eq('id', competitionId).maybeSingle()
  const checkInOn = setting?.check_in ?? false
  const entriesQuery = () => {
    const query = supabase.from('entries').select('id, entry_mark, initial_pb, initial_sb, athletes(club_id)').eq('competition_event_id', round.competition_event_id).eq('status', 'entered').is('absent_at', null)
    // Absent athletes are never seeded; with check-in on, only those marked here are (migration 20270213000000).
    return checkInOn ? query.not('checked_in_at', 'is', null) : query
  }
  const [entered, { data: standing, error: standingError }] = await Promise.all([
    allRows((from, to) => entriesQuery().order('id').range(from, to)).catch(() => null),
    part ? supabase.rpc('combined_results', { p_event: round.competition_event_id }) : { data: [], error: null },
  ])
  if (!entered || standingError) return { status: 'error', message: NOT_ALLOWED, values }
  // Whoever did not start an earlier event of the decathlon is out of the rest.
  const out = new Set((standing ?? []).filter((r) => r.overall === 'dns' || r.overall === 'dnf').map((r) => r.entry_id))
  const entries = entered.filter((e) => !out.has(e.id))
  if (!entries.length) {
    return {
      status: 'error',
      message: checkInOn
        ? 'Nobody is marked here for this event yet. Tick athletes on the Check-in page, or turn check-in off.'
        : 'Nobody is entered in this event yet, or everyone is marked absent.',
      values,
    }
  }

  const plan = seed(
    entries.map((e) => {
      // Their marks are for the whole decathlon, in points, so its events are drawn by lot.
      return { entryId: e.id, mark: part ? null : seedMark(e, def), team: e.athletes?.club_id }
    }),
    { heats, lanes, laneDraw, track: trackOf(def), result: def.result_type, perLane, circle: circleOf(def) },
  )
  if (!plan.ok) return { status: 'error', fieldErrors: { [plan.field]: plan.message }, values }

  const { error } = await supabase.rpc('save_start_list', {
    p_round: roundId,
    p_lanes: lanes,
    p_heats: plan.heats.map((h) => h.map((p) => ({ entry: p.entryId, position: p.position }))),
  })
  if (error?.message === 'has_results') return { status: 'error', message: LOCKED, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  refresh(competitionId)
  return { status: 'success', message: `Seeded ${entries.length} ${entries.length === 1 ? 'athlete' : 'athletes'}.`, values }
}

/**
 * Seeds a later round from the official results of the round before: Q by place in each heat, then q by mark,
 * ranked as World Athletics does and spread across heats like a first round: up to 400 m and in relays by place, then
 * mark; in longer races by their best time, from the entry or an earlier round (Technical Rule 20.3.2).
 */
export async function seedFromResults(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const values = { heats: text(form, 'heats'), lanes: text(form, 'lanes'), laneDraw: text(form, 'lane_draw'), perLane: text(form, 'per_lane') }
  if (!UUID.test(competitionId) || !UUID.test(roundId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: round } = await supabase
    .from('event_rounds')
    .select('id, kind, competition_events(competition_id, event_definitions(code, result_type, uses_lanes, category, distance_m, road_race_profile, sport), event_rounds(id, kind, advance_by_place, advance_by_time))')
    .eq('id', roundId)
    .maybeSingle()
  const event = round?.competition_events
  const def = event?.event_definitions
  if (!round || !event || !def || event.competition_id !== competitionId) {
    return { status: 'error', message: NOT_ALLOWED, values }
  }
  if (round.kind === 'part') return { status: 'error', message: NOT_ALLOWED, values }
  const previous = event.event_rounds
    .filter((r) => roundOrder(r.kind) < roundOrder(round.kind))
    .sort((a, b) => roundOrder(b.kind) - roundOrder(a.kind))[0]
  if (!previous) return { status: 'error', message: NOT_ALLOWED, values }
  if (!previous.advance_by_place && !previous.advance_by_time) {
    return { status: 'error', message: 'Set how many go through (Q by place, q by time) for the round before, on the Schedule page.', values }
  }

  const prevHeats = await loadRoundResults(supabase, previous.id)
  if (prevHeats.length === 0 || prevHeats.some((h) => !h.official)) {
    return { status: 'error', message: 'Every heat of the round before must be official first.', values }
  }
  const { ranking } = roundQualification(prevHeats, def.result_type as ResultKind, previous.advance_by_place, previous.advance_by_time)
  if (ranking.length === 0) return { status: 'error', message: 'Nobody qualified from the round before.', values }

  const heats = wholeNumber(values.heats)
  const lanes = def.uses_lanes ? wholeNumber(values.lanes) : null
  if (heats === null) return { status: 'error', fieldErrors: { heats: 'Use a whole number.' }, values }
  if (def.uses_lanes && lanes === null) return { status: 'error', fieldErrors: { lanes: `Use a whole number from 1 to ${MAX_LANES}.` }, values }
  const laneDraw: LaneDraw = values.laneDraw === 'ranked' ? 'ranked' : 'lot'
  const perLane = sharesLanes(def) && values.perLane === '2' ? 2 : 1

  // On water only the times of the round before count, not the entry or an older round.
  const earlier = onWater(def) ? [previous.id] : event.event_rounds.filter((r) => roundOrder(r.kind) < roundOrder(round.kind)).map((r) => r.id)
  const [{ data: entries, error: entriesError }, { data: ran, error: ranError }] = await Promise.all([
    supabase.from('entries').select('id, entry_mark, initial_pb, initial_sb, athletes(club_id)').in('id', ranking),
    supabase.from('current_results').select('entry_id, mark').in('event_round_id', earlier).in('entry_id', ranking).not('mark', 'is', null),
  ])
  if (entriesError || ranError) return { status: 'error', message: NOT_ALLOWED, values }
  const kind = def.result_type as ResultKind
  const qualified = ranking.map((entryId) => {
    const e = entries.find((x) => x.id === entryId)
    const marks = ran.filter((r) => r.entry_id === entryId).map((r) => formatMark(r.mark!, kind, { road: def.road_race_profile }))
    const known = e && !onWater(def) ? seedMark(e, def) : null
    const best = rank([...marks, ...(known ? [known] : [])].map((mark) => ({ entryId, mark })), kind)[0]
    return { entryId, mark: best?.mark ?? null, team: e?.athletes?.club_id }
  })
  const plan = seedRanking(seedsByTime(def) ? rank(qualified, kind) : qualified, { heats, lanes, laneDraw, track: trackOf(def), perLane, circle: circleOf(def) })
  if (!plan.ok) return { status: 'error', fieldErrors: { [plan.field]: plan.message }, values }

  const { error } = await supabase.rpc('save_start_list', {
    p_round: roundId,
    p_lanes: lanes,
    p_heats: plan.heats.map((h) => h.map((p) => ({ entry: p.entryId, position: p.position }))),
  })
  if (error?.message === 'has_results') return { status: 'error', message: LOCKED, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  refresh(competitionId)
  return { status: 'success', message: `Seeded ${ranking.length} qualifiers.`, values }
}

// ---------------------------------------------------------------- the table: each box saves itself
// As on the Results page, these answer with a message when something was not saved, and the table refreshes the page.

function refused(error: { message: string; code?: string }): Saved {
  if (error.message === 'has_results') return { message: LOCKED }
  if (error.message === 'no_such_lane') return { message: 'There is no such lane here.' }
  if (error.message === 'one_per_lane') return { message: 'Only the 800m can have two athletes in a lane.' }
  return { message: saveErrorMessage(error, NOT_ALLOWED) }
}

const allIds = (ids: string[]) => Array.isArray(ids) && ids.length > 0 && ids.length <= 500 && ids.every((x) => UUID.test(x))

/** What a heat needs to tell whether two athletes may share a lane. */
const HEAT_EVENT = 'event_rounds(part_definition:event_definitions(code, category, distance_m, sport, uses_lanes), competition_events(event_definitions(code, category, distance_m, sport, uses_lanes)))' as const
type HeatDef = Parameters<typeof sharesLanes>[0]
const heatShares = (h: { event_rounds: { part_definition: HeatDef | null; competition_events: { event_definitions: HeatDef } } }) =>
  sharesLanes(h.event_rounds.part_definition ?? h.event_rounds.competition_events.event_definitions)

export async function clearStartList(roundId: string): Promise<Saved> {
  if (!UUID.test(roundId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { error } = await supabase.rpc('save_start_list', { p_round: roundId, p_lanes: null, p_heats: [] })
  return error ? refused(error) : {}
}

/** Another lane or order in the same heat. Whoever held it swaps. In the 800m also 2.1 or 2.2, one half of lane 2. */
export async function savePlace(assignmentId: string, heatId: string, raw: string): Promise<Saved> {
  if (!UUID.test(assignmentId) || !UUID.test(heatId)) return { message: NOT_ALLOWED }
  const typed = String(raw).trim().replace(',', '.')
  if (!/^[1-9]\d?(\.[12])?$/.test(typed)) return { message: 'Use a whole number from 1 to 99.' }
  const position = Number(typed)
  const supabase = await createClient()
  const { error } = await supabase.rpc('move_start_list_place', { p_assignment: assignmentId, p_heat: heatId, p_position: position })
  if (error?.message === 'lane_full') return { message: `Lane ${position} already has two athletes. Type ${position}.1 or ${position}.2 to swap with one of them.` }
  return error ? refused(error) : {}
}

/**
 * Athletes to another heat: the same lane if it is free, else the free one nearest the middle; without lanes, the end
 * of the order. One athlete moved to a full heat swaps with whoever has their lane there.
 */
export async function moveToHeat(assignmentIds: string[], heatId: string): Promise<Saved> {
  if (!allIds(assignmentIds) || !UUID.test(heatId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const [{ data: heat }, { data: moving }] = await Promise.all([
    supabase.from('heats').select(`lanes, heat_assignments(position), ${HEAT_EVENT}`).eq('id', heatId).maybeSingle(),
    supabase.from('heat_assignments').select('id, heat_id, position').in('id', assignmentIds).order('position'),
  ])
  if (!heat || !moving?.length) return { message: NOT_ALLOWED }
  const taken = heat.heat_assignments.map((a) => a.position)
  const shared = heatShares(heat)
  for (const a of moving.filter((m) => m.heat_id !== heatId)) {
    const lane = Math.trunc(a.position)
    const free = heat.lanes !== null && lane <= heat.lanes && !taken.some((t) => Math.trunc(t) === lane) ? lane : nextFreePosition(taken, heat.lanes, shared)
    if (free === null && assignmentIds.length > 1) return { message: 'That one is full, so not everyone was moved.' }
    // Two in every lane there: swap with the first half of the same lane.
    const position = free ?? (shared && a.position === lane ? lane + 0.1 : a.position)
    const { error } = await supabase.rpc('move_start_list_place', { p_assignment: a.id, p_heat: heatId, p_position: position })
    if (error) return refused(error)
    taken.push(position)
  }
  return {}
}

export async function takeOff(assignmentIds: string[]): Promise<Saved> {
  if (!allIds(assignmentIds)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data, error } = await supabase.from('heat_assignments').delete().in('id', assignmentIds).select('id')
  if (error) return refused(error)
  return data.length ? {} : { message: NOT_ALLOWED }
}

/** Scratched athletes keep their place on the list, crossed out. */
export async function setScratched(entryIds: string[], scratched: boolean): Promise<Saved> {
  if (!allIds(entryIds)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('entries')
    .update({ status: scratched === true ? 'scratched' : 'entered' })
    .in('id', entryIds)
    .select('id')
  return error || !data.length ? { message: NOT_ALLOWED } : {}
}

/** Entered athletes onto the list: into one heat, or (no heat) each into the emptiest one. */
export async function addAthletes(roundId: string, entryIds: string[], heatId: string): Promise<Saved> {
  if (!UUID.test(roundId) || !allIds(entryIds) || (heatId && !UUID.test(heatId))) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data } = await supabase.from('heats').select(`id, lanes, heat_assignments(position), ${HEAT_EVENT}`).eq('event_round_id', roundId).order('number')
  const heats = (data ?? []).filter((h) => !heatId || h.id === heatId).map((h) => ({ id: h.id, lanes: h.lanes, shared: heatShares(h), taken: h.heat_assignments.map((a) => a.position) }))
  if (heats.length === 0) return { message: NOT_ALLOWED }
  const rows = []
  for (const entryId of new Set(entryIds)) {
    const open = heats.filter((h) => nextFreePosition(h.taken, h.lanes, h.shared) !== null).sort((a, b) => a.taken.length - b.taken.length)[0]
    if (!open) return { message: `There are only ${rows.length} free lanes. Choose fewer athletes, or seed again with more heats.` }
    const position = nextFreePosition(open.taken, open.lanes, open.shared)!
    open.taken.push(position)
    rows.push({ event_round_id: roundId, heat_id: open.id, entry_id: entryId, position })
  }
  const { error } = await supabase.from('heat_assignments').insert(rows)
  if (error?.code === '23505') return { message: 'Someone else just changed this list. Close this, look again, then add them.' }
  return error ? refused(error) : {}
}

export async function saveBib(competitionId: string, athleteId: string, raw: string): Promise<Saved> {
  const form = new FormData()
  form.set('competition_id', competitionId)
  form.set('athlete_id', athleteId)
  form.set('number', String(raw))
  const result = await setBib(IDLE, form)
  return result.status === 'error' ? { message: result.fieldErrors?.number ? `Bib: ${result.fieldErrors.number}.` : result.message } : {}
}

export type EntryBox = 'pb' | 'sb' | 'seed' | 'note'

/** A personal best, season best, seed mark or note. An empty box takes it back. */
export async function saveEntryBox(roundId: string, entryId: string, box: EntryBox, raw: string): Promise<Saved> {
  if (!UUID.test(roundId) || !UUID.test(entryId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data: entry } = await supabase.from('entries').select('competition_events(event_definitions(result_type, road_race_profile))').eq('id', entryId).maybeSingle()
  const def = entry?.competition_events?.event_definitions
  if (!def) return { message: NOT_ALLOWED }
  const save = async (values: { initial_pb: number | null } | { initial_sb: number | null } | { entry_mark: string | null } | { start_note: string | null }): Promise<Saved> => {
    const { data, error } = await supabase.from('entries').update(values).eq('id', entryId).select('id')
    return error || !data.length ? { message: NOT_ALLOWED } : {}
  }

  if (box === 'note') {
    const note = String(raw).replace(/\s+/g, ' ').trim()
    return note.length > 100 ? { message: 'Use at most 100 characters.' } : save({ start_note: note || null })
  }
  const kind = def.result_type as ResultKind
  const typed = quickMark(String(raw), kind, def.road_race_profile)
  const mark = typed ? parseMark(typed, kind) : null
  if (mark && !mark.ok) return { message: mark.message }
  if (box === 'seed') {
    const seedMark = parseEntryMark(typed)
    return seedMark === undefined ? { message: 'Use at most two decimals.' } : save({ entry_mark: seedMark })
  }
  if (box !== 'pb' && box !== 'sb') return { message: NOT_ALLOWED }

  const put = (value: number | null) => save(box === 'pb' ? { initial_pb: value } : { initial_sb: value })
  const value = mark ? mark.value : null
  const saved = await put(value)
  if (saved.message) return saved
  // The better of what is typed and what EdgeTime knows counts: say so when that is not what was typed.
  const { data: bests } = await supabase.rpc('round_bests', { p_round: roundId }).eq('entry_id', entryId)
  const now = bests?.[0]?.[box] ?? null
  if (now === null || now === value) return {}
  if (value !== null) await put(null)
  const known = formatMark(now, kind, { road: def.road_race_profile })
  return { reset: true, message: `${known} stays: ${box === 'pb' ? 'it is their season best or comes from' : 'it comes from'} earlier results on EdgeTime.` }
}
