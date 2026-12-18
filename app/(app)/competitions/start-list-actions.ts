'use server'

// Start lists of a competition's rounds. RLS allows these only to the competition's managers; the database
// also checks that every athlete belongs to the round's event and that lanes exist (20261217000000_start_lists).
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text } from '@/lib/auth/validation'
import { roundOrder } from '@/lib/events'
import { loadRoundResults, roundQualification } from '@/lib/round-results'
import type { ResultKind } from '@/lib/results'
import { MAX_LANES, nextFreePosition, seed, seedRanking, type LaneDraw } from '@/lib/seeding'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'
const LOCKED = 'Results have been entered for this round, so its start list can no longer change.'

function back(competitionId: string, roundId: string, notice: string): never {
  redirect(`/competitions/${competitionId}/start-lists?round=${roundId}&notice=${notice}`)
}

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
}

function wholeNumber(raw: string): number | null {
  return /^\d{1,3}$/.test(raw) ? Number(raw) : null
}

/** Seeds the first round of an event from its entries, replacing any start list it had. */
export async function seedRound(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const values = { heats: text(form, 'heats'), lanes: text(form, 'lanes'), laneDraw: text(form, 'lane_draw') }
  if (!UUID.test(competitionId) || !UUID.test(roundId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: round } = await supabase
    .from('event_rounds')
    .select('id, kind, competition_event_id, competition_events(competition_id, event_definitions(result_type, uses_lanes, category), event_rounds(kind))')
    .eq('id', roundId)
    .maybeSingle()
  const event = round?.competition_events
  const def = event?.event_definitions
  if (!round || !event || !def || event.competition_id !== competitionId) return { status: 'error', message: NOT_ALLOWED, values }
  const first = Math.min(...event.event_rounds.map((r) => roundOrder(r.kind)))
  if (roundOrder(round.kind) !== first) return { status: 'error', message: NOT_ALLOWED, values }

  const heats = wholeNumber(values.heats)
  const lanes = def.uses_lanes ? wholeNumber(values.lanes) : null
  if (heats === null) return { status: 'error', fieldErrors: { heats: 'Use a whole number.' }, values }
  if (def.uses_lanes && lanes === null) return { status: 'error', fieldErrors: { lanes: `Use a whole number from 1 to ${MAX_LANES}.` }, values }
  const laneDraw: LaneDraw = values.laneDraw === 'ranked' ? 'ranked' : 'lot'

  const { data: setting } = await supabase.from('competitions').select('check_in').eq('id', competitionId).maybeSingle()
  const checkInOn = setting?.check_in ?? false
  let entriesQuery = supabase.from('entries').select('id, entry_mark').eq('competition_event_id', round.competition_event_id).eq('status', 'entered')
  // With check-in on, only athletes who reported to the call room are seeded (migration 20270106000000_check_in).
  if (checkInOn) entriesQuery = entriesQuery.not('checked_in_at', 'is', null)
  const { data: entries, error: entriesError } = await entriesQuery
  if (entriesError) return { status: 'error', message: NOT_ALLOWED, values }
  if (!entries?.length) {
    return {
      status: 'error',
      message: checkInOn
        ? 'Nobody has checked in for this event yet. Check athletes in on the Check-in page, or turn check-in off.'
        : 'Nobody is entered in this event yet.',
      values,
    }
  }

  const plan = seed(
    entries.map((e) => ({ entryId: e.id, mark: e.entry_mark })),
    { heats, lanes, laneDraw, result: def.result_type },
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

export async function clearStartList(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  if (!UUID.test(competitionId) || !UUID.test(roundId)) redirect('/account')
  const supabase = await createClient()
  const { error } = await supabase.rpc('save_start_list', { p_round: roundId, p_lanes: null, p_heats: [] })
  if (error) back(competitionId, roundId, error.message === 'has_results' ? 'locked' : 'not-allowed')
  refresh(competitionId)
  back(competitionId, roundId, 'cleared')
}

/** Moves an athlete to a heat and lane (or order). Whoever held that place swaps with them. */
export async function moveAthlete(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const assignmentId = text(form, 'id')
  const heatId = text(form, 'heat_id')
  const raw = text(form, 'position')
  const values = { heat: heatId, position: raw }
  if (!UUID.test(competitionId) || !UUID.test(assignmentId) || !UUID.test(heatId)) return { status: 'error', message: NOT_ALLOWED, values }
  const position = wholeNumber(raw)
  if (position === null || position < 1 || position > 99) return { status: 'error', fieldErrors: { position: 'Use a whole number.' }, values }

  const supabase = await createClient()
  const { error } = await supabase.rpc('move_start_list_place', { p_assignment: assignmentId, p_heat: heatId, p_position: position })
  if (error?.message === 'no_such_lane') return { status: 'error', fieldErrors: { position: 'That heat has no such lane.' }, values }
  if (error?.message === 'has_results') return { status: 'error', message: 'That heat has results, so it is locked.', values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }
  refresh(competitionId)
  return { status: 'success', message: 'Moved', values }
}

export async function removeFromStartList(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const id = text(form, 'id')
  if (!UUID.test(competitionId) || !UUID.test(roundId) || !UUID.test(id)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase.from('heat_assignments').delete().eq('id', id).select('id')
  if (error?.message === 'has_results') back(competitionId, roundId, 'locked')
  if (error || !data?.length) back(competitionId, roundId, 'not-allowed')
  refresh(competitionId)
  back(competitionId, roundId, 'removed')
}

/** Adds an entered athlete to a heat, in the free lane nearest the middle or at the end of the order. */
export async function addToStartList(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const entryId = text(form, 'entry_id')
  const heatId = text(form, 'heat_id')
  const values = { entry: entryId, heat: heatId }
  if (!UUID.test(competitionId) || !UUID.test(roundId)) return { status: 'error', message: NOT_ALLOWED, values }
  if (!UUID.test(entryId)) return { status: 'error', fieldErrors: { entry: 'Choose an athlete.' }, values }
  if (!UUID.test(heatId)) return { status: 'error', fieldErrors: { heat: 'Choose a heat.' }, values }

  const supabase = await createClient()
  const { data: heat } = await supabase
    .from('heats')
    .select('id, number, lanes, heat_assignments(position)')
    .eq('id', heatId)
    .eq('event_round_id', roundId)
    .maybeSingle()
  if (!heat) return { status: 'error', message: NOT_ALLOWED, values }
  const position = nextFreePosition(heat.heat_assignments.map((a) => a.position), heat.lanes)
  const unit = text(form, 'unit') === 'group' ? 'group' : 'heat'
  if (position === null) return { status: 'error', fieldErrors: { heat: `Every lane in ${unit} ${heat.number} is taken.` }, values }

  const { error } = await supabase
    .from('heat_assignments')
    .insert({ event_round_id: roundId, heat_id: heatId, entry_id: entryId, position })
  if (error?.code === '23505') return { status: 'error', message: 'That athlete is already in this round, or the place was just taken. Try again.', values }
  if (error?.message === 'has_results') return { status: 'error', message: LOCKED, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }
  refresh(competitionId)
  return { status: 'success', message: `Added to ${unit} ${heat.number}, ${heat.lanes ? 'lane' : 'place'} ${position}.` }
}

/**
 * Seeds a later round from the official results of the round before: Q by place in each heat, then q by mark,
 * ranked as World Athletics ranks qualifiers (by place, then mark) and spread across heats like a first round.
 */
export async function seedFromResults(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const values = { heats: text(form, 'heats'), lanes: text(form, 'lanes'), laneDraw: text(form, 'lane_draw') }
  if (!UUID.test(competitionId) || !UUID.test(roundId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: round } = await supabase
    .from('event_rounds')
    .select('id, kind, competition_events(competition_id, event_definitions(result_type, uses_lanes, category), event_rounds(id, kind, advance_by_place, advance_by_time))')
    .eq('id', roundId)
    .maybeSingle()
  const event = round?.competition_events
  const def = event?.event_definitions
  if (!round || !event || !def || event.competition_id !== competitionId) {
    return { status: 'error', message: NOT_ALLOWED, values }
  }
  const previous = event.event_rounds
    .filter((r) => roundOrder(r.kind) < roundOrder(round.kind))
    .sort((a, b) => roundOrder(b.kind) - roundOrder(a.kind))[0]
  if (!previous) return { status: 'error', message: NOT_ALLOWED, values }
  if (!previous.advance_by_place && !previous.advance_by_time) {
    return { status: 'error', message: 'Set how many go through (Q by place, q by time) for the round before, on the Events page.', values }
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

  const plan = seedRanking(ranking, { heats, lanes, laneDraw })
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
