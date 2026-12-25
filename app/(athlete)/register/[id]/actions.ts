'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { refusalMessage } from '@/lib/registration'
import { readMarks, type AskedMarks } from '@/lib/registration-marks'
import { createClient } from '@/lib/supabase/server'

// The registration page for the account holder, or for one of their athletes (?for=).
function pageFor(competitionId: string, athlete: string) {
  return `/register/${competitionId}${athlete ? `?for=${athlete}&` : '?'}`
}

/**
 * The marks typed for the ticked events. `picks` pairs each event with the name its boxes carry. Null when one can't
 * be read; the form checks them first, so that is rare.
 */
async function typedMarks(supabase: Awaited<ReturnType<typeof createClient>>, form: FormData, picks: { event: string; key: string }[]) {
  if (![...form.keys()].some((k) => /^(pb|sb|seed):/.test(k))) return new Map<string, AskedMarks>()
  const { data } = await supabase.from('competition_events').select('id, event_definitions(result_type, road_race_profile)').eq('competition_id', text(form, 'competition_id'))
  const defs = new Map((data ?? []).map((e) => [e.id, e.event_definitions]))
  const marks = new Map<string, AskedMarks>()
  for (const { event, key } of picks) {
    const def = defs.get(event)
    const typed = def ? readMarks(form, key, def) : {}
    if (!typed) return null
    marks.set(key, typed)
  }
  return marks
}

/** Sends the request for the ticked events; the database checks deadline, eligibility and whose athlete it is. */
export async function requestEntries(form: FormData) {
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(competitionId)) redirect('/feed')
  const athlete = UUID.test(text(form, 'athlete')) ? text(form, 'athlete') : ''
  const team = UUID.test(text(form, 'team')) ? text(form, 'team') : ''
  const events = form.getAll('event').filter((v): v is string => typeof v === 'string' && UUID.test(v))
  const back = pageFor(competitionId, athlete)
  if (events.length === 0) redirect(`${back}error=choose_events`)

  const supabase = await createClient()
  const marks = await typedMarks(supabase, form, events.map((event) => ({ event, key: event })))
  if (!marks) redirect(`${back}error=mark_unreadable`)
  const { data, error } = await supabase.rpc('register_for_events', {
    p_competition: competitionId,
    p_events: events,
    ...(athlete ? { p_athlete: athlete } : {}),
    ...(team ? { p_team: team } : {}),
    p_marks: Object.fromEntries(marks),
  })
  if (error) redirect(`${back}error=${encodeURIComponent(error.message)}`)
  revalidatePath(`/register/${competitionId}`)
  redirect(`${back}sent=${data ?? 0}`)
}

/** Sends every ticked "athlete:event" pair of a coach's team in one go; the database takes all of them or none. */
export async function requestSquad(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const picks = form.getAll('pick').map((v) => String(v).split(':'))
  if (!UUID.test(competitionId) || picks.length === 0 || !picks.every((p) => p.length === 2 && p.every((v) => UUID.test(v)))) {
    return { status: 'error', message: refusalMessage('choose_events') }
  }
  const women = text(form, 'women_team')
  const men = text(form, 'men_team')
  const supabase = await createClient()
  const marks = await typedMarks(supabase, form, picks.map((p) => ({ event: p[1]!, key: p.join(':') })))
  if (!marks) return { status: 'error', message: refusalMessage('mark_unreadable') }
  const byAthlete: Record<string, Record<string, AskedMarks>> = {}
  for (const [athlete, event] of picks) (byAthlete[athlete!] ??= {})[event!] = marks.get(`${athlete}:${event}`) ?? {}
  const { data, error } = await supabase.rpc('register_squad', {
    p_competition: competitionId,
    p_athletes: picks.map((p) => p[0]!),
    p_events: picks.map((p) => p[1]!),
    ...(UUID.test(women) ? { p_women_team: women } : {}),
    ...(UUID.test(men) ? { p_men_team: men } : {}),
    p_marks: byAthlete,
  })
  if (error) return { status: 'error', message: `${refusalMessage(error.message)} Nothing was sent.` }
  revalidatePath(`/register/${competitionId}`, 'layout')
  const people = new Set(picks.map((p) => p[0])).size
  return {
    status: 'success',
    message: data
      ? `Sent ${data} ${data === 1 ? 'entry' : 'entries'} for ${people} ${people === 1 ? 'athlete' : 'athletes'}. The organizer decides on any that still say waiting.`
      : 'Those events were already asked for.',
  }
}

// The runners picked in a team form: legs 1 to 4 run, empty reserves are left out. Empty if a leg is missing.
function runnersOf(form: FormData) {
  const legs = [1, 2, 3, 4, 5, 6].map((i) => text(form, `leg${i}`)).map((v) => (UUID.test(v) ? v : ''))
  return legs.slice(0, 4).every(Boolean) ? [...legs.slice(0, 4), ...legs.slice(4).filter(Boolean)] : []
}

// The meet team a relay team runs for (the meet's own teams, such as states); none when not picked.
function meetTeam(form: FormData) {
  const id = text(form, 'meet_team')
  return UUID.test(id) ? { p_meet_team: id } : {}
}

/** Asks to enter a team of the coach's athletes in a relay; the database checks every runner. */
export async function requestTeam(form: FormData) {
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(competitionId)) redirect('/feed')
  const event = text(form, 'event')
  const athletes = runnersOf(form)
  const back = `/register/${competitionId}?relay=1&`
  if (!UUID.test(event) || athletes.length === 0) redirect(`${back}error=four_to_six_runners#relays`)

  const supabase = await createClient()
  const { error } = await supabase.rpc('register_relay_team', {
    p_competition: competitionId,
    p_event: event,
    p_team_name: text(form, 'team_name'),
    p_athletes: athletes,
    ...meetTeam(form),
  })
  if (error) redirect(`${back}error=${encodeURIComponent(error.message)}#relays`)
  revalidatePath(`/register/${competitionId}`)
  redirect(`${back}team=sent#relays`)
}

/** Changes a team request the organizer has not decided yet; the database checks it as a new request. */
export async function changeTeam(id: string, form: FormData) {
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(competitionId) || !UUID.test(id)) redirect('/feed')
  const athletes = runnersOf(form)
  const back = `/register/${competitionId}?relay=1&`
  if (athletes.length === 0) redirect(`${back}error=four_to_six_runners#relays`)

  const supabase = await createClient()
  const { error } = await supabase.rpc('edit_relay_team', { p_id: id, p_team_name: text(form, 'team_name'), p_athletes: athletes, ...meetTeam(form) })
  if (error) redirect(`${back}error=${encodeURIComponent(error.message)}#relays`)
  revalidatePath(`/register/${competitionId}`)
  redirect(`${back}team=changed#relays`)
}

/** Withdraws a request the organizer has not decided yet (RLS allows only the account's own pending ones). */
export async function withdrawRequest(id: string, form: FormData) {
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(competitionId) || !UUID.test(id)) redirect('/feed')
  const athlete = UUID.test(text(form, 'athlete')) ? text(form, 'athlete') : ''
  const supabase = await createClient()
  const { data } = await supabase.from('registrations').delete().eq('id', id).select('id')
  revalidatePath(`/register/${competitionId}`)
  redirect(`${pageFor(competitionId, athlete)}${data?.length ? 'withdrawn=1' : 'error=not_withdrawn'}`)
}
