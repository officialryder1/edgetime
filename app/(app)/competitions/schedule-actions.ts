'use server'

// The Schedule page saves each change by itself. RLS allows these writes only to the competition's managers; every
// action re-checks input. They answer with a message when something was not saved, and with nothing when it was.
import { revalidatePath } from 'next/cache'
import { UUID } from '@/lib/auth/validation'
import { localToUtc, utcToLocal } from '@/lib/competitions'
import { AGE_GROUP_PRESETS, isRoundKind, parseAdvance, ROUND_LABEL, roundAdvances, ROUND_TITLE_MAX, TIMINGS } from '@/lib/events'
import { isHurdles, parseHurdle, parseWeight, sizeOf } from '@/lib/hurdles'
import { createClient } from '@/lib/supabase/server'

export type Saved = { message?: string }

const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'
const LOST = 'That round is no longer here. Reload the page.'

function done(competitionId: string): Saved {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  return {}
}

async function findRound(id: string) {
  const supabase = await createClient()
  const { data } = UUID.test(id)
    ? await supabase.from('event_rounds').select('id, kind, starts_at, part_definition:event_definitions(result_type), competition_events(competition_id, event_definitions(result_type), competitions(timezone))').eq('id', id).maybeSingle()
    : { data: null }
  const event = data?.competition_events
  return data && event?.competitions
    ? { supabase, round: data, competitionId: event.competition_id, timezone: event.competitions.timezone }
    : null
}

export type RoundChange = { kind: string } | { title: string } | { timing: string } | { place: string; byTime: string }

/** The round itself, its title, how it is timed, or how many go through. */
export async function saveRound(id: string, change: RoundChange): Promise<Saved> {
  const found = await findRound(id)
  if (!found) return { message: LOST }
  const { supabase, round, competitionId } = found

  let row: { kind?: typeof round.kind; title?: string | null; timing?: string; advance_by_place?: number | null; advance_by_time?: number | null }
  if ('kind' in change) {
    if (!isRoundKind(change.kind) || change.kind === 'final' || round.kind === 'final' || round.kind === 'part') return { message: NOT_ALLOWED }
    // Nobody goes through from an extra final.
    row = { kind: change.kind, ...(roundAdvances(change.kind) ? {} : { advance_by_place: null, advance_by_time: null }) }
  } else if ('title' in change) {
    const title = String(change.title).replace(/\s+/g, ' ').trim()
    if (title.length > ROUND_TITLE_MAX) return { message: `Use at most ${ROUND_TITLE_MAX} characters.` }
    row = { title: title || null }
  } else if ('timing' in change) {
    // Jumps, throws and combined events are not timed.
    if (!TIMINGS.some((t) => t.value === change.timing) || (round.part_definition ?? round.competition_events?.event_definitions)?.result_type !== 'time') return { message: NOT_ALLOWED }
    row = { timing: change.timing }
  } else {
    const place = parseAdvance(String(change.place).trim())
    const byTime = parseAdvance(String(change.byTime).trim())
    if (place === undefined || byTime === undefined) return { message: 'Use whole numbers from 1 to 99, or leave them empty.' }
    if (!roundAdvances(round.kind)) return { message: NOT_ALLOWED }
    row = { advance_by_place: place, advance_by_time: byTime }
  }

  const { data, error } = await supabase.from('event_rounds').update(row).eq('id', id).select('id')
  if (error?.code === '23505' && row.kind) return { message: `This event already has ${ROUND_LABEL[row.kind].toLowerCase()}.` }
  if (error || !data?.length) return { message: NOT_ALLOWED }
  return done(competitionId)
}

/**
 * Gives rounds their day and time (the venue's), `gap` minutes apart in the order given. No time takes their times away.
 */
export async function timeRounds(competitionId: string, ids: string[], date: string, time: string, gap = 0): Promise<Saved> {
  if (!UUID.test(competitionId) || !Array.isArray(ids) || ids.length === 0 || ids.length > 500 || !ids.every((id) => UUID.test(id))) return { message: NOT_ALLOWED }
  if (!Number.isInteger(gap) || gap < 0 || gap > 600) return { message: 'Leave from 0 to 600 minutes between rounds.' }
  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('timezone').eq('id', competitionId).maybeSingle()
  if (!c) return { message: NOT_ALLOWED }
  const first = time ? localToUtc(date, time, c.timezone) : null
  if (time && !first) return { message: 'Enter both the day and the time.' }

  // One update for everything that starts at the same moment.
  const at = (i: number) => (first ? new Date(first.getTime() + i * gap * 60_000).toISOString() : null)
  const batches = Map.groupBy(ids.map((id, i) => ({ id, at: at(i) })), (r) => r.at)
  const results = await Promise.all(
    [...batches].map(([startsAt, list]) =>
      supabase.from('event_rounds').update({ starts_at: startsAt }).in('id', list.map((r) => r.id)).select('id'),
    ),
  )
  const saved = results.reduce((n, r) => n + (r.data?.length ?? 0), 0)
  if (saved) done(competitionId)
  if (saved === ids.length) return {}
  return { message: saved ? `Only ${saved} of ${ids.length} rounds were saved. Try the others again.` : NOT_ALLOWED }
}

/** This meet's own hurdle height or throwing weight for one event; empty goes back to the standard one. */
export async function saveEventSize(eventId: string, value: string): Promise<Saved> {
  if (!UUID.test(eventId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data: event } = await supabase.from('competition_events').select('event_code, competition_id').eq('id', eventId).maybeSingle()
  const kind = event && sizeOf(event.event_code)
  if (!kind) return { message: NOT_ALLOWED }
  const typed = String(value).trim()
  const hurdles = isHurdles(event.event_code)
  const size = hurdles ? parseHurdle(typed) : parseWeight(event.event_code, typed)
  if (size === undefined)
    return {
      message: hurdles
        ? 'Not saved. Write the hurdle height in centimetres, from 30 to 110. For example 76.2.'
        : kind.unit === 'kg'
          ? 'Not saved. Write the weight in kilograms, from 0.1 to 26. For example 7.26.'
          : 'Not saved. Write the weight in grams, from 100 to 9999. For example 600.',
    }
  const { data, error } = await supabase.from('competition_events').update(hurdles ? { hurdle_cm: size } : { implement_g: size }).eq('id', eventId).select('id')
  if (error || !data?.length) return { message: NOT_ALLOWED }
  revalidatePath(`/results/${event.competition_id}`, 'layout')
  return done(event.competition_id)
}

/** One heat's own start, on the round's day; empty goes back to the round's time. */
export async function saveHeatTime(roundId: string, heatId: string, time: string): Promise<Saved> {
  const found = await findRound(roundId)
  if (!found || !UUID.test(heatId)) return { message: LOST }
  const { supabase, round, competitionId, timezone } = found
  if (time && !round.starts_at) return { message: 'Give the round a time first.' }
  const at = time ? localToUtc(utcToLocal(round.starts_at!, timezone).date, time, timezone) : null
  if (time && !at) return { message: 'Enter a time such as 10:05.' }
  const { data, error } = await supabase.from('heats').update({ starts_at: at?.toISOString() ?? null }).eq('id', heatId).eq('event_round_id', roundId).select('id')
  if (error || !data?.length) return { message: NOT_ALLOWED }
  return done(competitionId)
}

export async function addRound(competitionId: string, eventId: string, kind: string): Promise<Saved> {
  if (!UUID.test(competitionId) || !UUID.test(eventId) || !isRoundKind(kind)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { error } = await supabase.from('event_rounds').insert({ competition_event_id: eventId, kind })
  if (error?.code === '23505') return { message: `This event already has ${ROUND_LABEL[kind].toLowerCase()}.` }
  if (error) return { message: NOT_ALLOWED }
  return done(competitionId)
}

/** Any round but the final, which every event keeps, and the events of a decathlon. */
export async function removeRound(id: string): Promise<Saved> {
  const found = await findRound(id)
  if (!found) return { message: LOST }
  const { data, error } = await found.supabase.from('event_rounds').delete().eq('id', id).not('kind', 'in', '(final,part)').select('id')
  if (error) return { message: 'This round has results, so it was not removed. Clear its results first.' }
  if (!data.length) return { message: NOT_ALLOWED }
  return done(found.competitionId)
}

const AGE_MESSAGES: Record<string, string> = {
  has_entries: 'An event that would be removed has entries or requests, so nothing was changed. Remove those first.',
  entries_do_not_fit: 'Not changed: someone entered is too old or too young for that age group, or has no date of birth.',
  pick_age_group: 'Tick at least one age group.',
}

/**
 * One event: exactly the age groups it is held for. A list of events: age groups to add to each. `presets` are common
 * groups the meet does not have yet: they are added to it. The database does it in one go.
 */
export async function saveAgeGroups(competitionId: string, events: string | string[], groupIds: string[], presets: string[]): Promise<Saved> {
  const fresh = Array.isArray(presets) ? AGE_GROUP_PRESETS.filter((p) => presets.includes(p.name)) : []
  if (!UUID.test(competitionId) || ![events].flat().every((id) => UUID.test(id)) || !Array.isArray(groupIds) || !groupIds.every((id) => UUID.test(id))) return { message: NOT_ALLOWED }
  if (groupIds.length + fresh.length === 0) return { message: AGE_MESSAGES.pick_age_group }

  const supabase = await createClient()
  let made: string[] = []
  if (fresh.length) {
    const { count } = await supabase.from('age_groups').select('id', { count: 'exact', head: true }).eq('competition_id', competitionId)
    const { data, error } = await supabase
      .from('age_groups')
      .insert(fresh.map((p, i) => ({ competition_id: competitionId, name: p.name, min_age: p.minAge, max_age: p.maxAge, sort_order: (count ?? 0) + i })))
      .select('id')
    if (error?.code === '23505') return { message: 'One of those age groups was just added by someone else. Reload the page.' }
    if (error) return { message: NOT_ALLOWED }
    made = data.map((g) => g.id)
  }
  const groups = [...groupIds, ...made]
  const { error } = Array.isArray(events)
    ? await supabase.rpc('add_event_age_groups', { p_events: events, p_groups: groups })
    : await supabase.rpc('set_event_age_groups', { p_event: events, p_groups: groups })
  if (error) {
    if (made.length) await supabase.from('age_groups').delete().in('id', made)
    return { message: AGE_MESSAGES[error.message] ?? NOT_ALLOWED }
  }
  return done(competitionId)
}
