'use server'

// Age groups and events of a competition (rounds: schedule-actions.ts). RLS allows these writes only to org admins,
// platform admins and the competition's managers; every action re-checks input on the server.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import {
  AGE_GROUP_PRESETS,
  eventAllowed,
  type EventSex,
  isSex,
  validateAgeGroup,
} from '@/lib/events'
import { isHurdles, parseHurdle } from '@/lib/hurdles'
import { createClient } from '@/lib/supabase/server'

const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
}

// ---------------------------------------------------------------- age groups

export async function addAgeGroup(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const preset = text(form, 'preset')
  const values = { preset, name: text(form, 'name'), minAge: text(form, 'minAge'), maxAge: text(form, 'maxAge') }
  if (!UUID.test(competitionId)) return { status: 'error', message: NOT_ALLOWED, values }

  let row: { name: string; min_age: number | null; max_age: number | null }
  const chosen = AGE_GROUP_PRESETS.find((p) => p.name === preset)
  if (chosen) {
    row = { name: chosen.name, min_age: chosen.minAge, max_age: chosen.maxAge }
  } else if (preset === 'custom') {
    const checked = validateAgeGroup(values.name.replace(/\s+/g, ' '), values.minAge, values.maxAge)
    if (!checked.ok) return { status: 'error', fieldErrors: checked.fieldErrors, values }
    row = { name: checked.name, min_age: checked.minAge, max_age: checked.maxAge }
  } else {
    return { status: 'error', fieldErrors: { preset: 'Choose an age group.' }, values }
  }

  const supabase = await createClient()
  const { count } = await supabase
    .from('age_groups')
    .select('id', { count: 'exact', head: true })
    .eq('competition_id', competitionId)
  const { error } = await supabase
    .from('age_groups')
    .insert({ ...row, competition_id: competitionId, sort_order: count ?? 0 })
  if (error?.code === '23505') return { status: 'error', message: `There is already an age group called ${row.name}.`, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  refresh(competitionId)
  return { status: 'success', message: `Added ${row.name}.` }
}

/** Only one without events: the database keeps the others. */
export async function removeAgeGroup(competitionId: string, id: string): Promise<{ message?: string }> {
  if (!UUID.test(id) || !UUID.test(competitionId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data, error } = await supabase.from('age_groups').delete().eq('id', id).eq('competition_id', competitionId).select('id')
  if (error?.code === '23503') return { message: 'That age group still has events, so it was not removed. Reload the page.' }
  if (error || !data.length) return { message: NOT_ALLOWED }
  refresh(competitionId)
  return {}
}

// ---------------------------------------------------------------- events

export type EventChange = { code: string; sex: EventSex; ageGroupId: string | null; on: boolean }

/**
 * Saves ticks from the Events page: `on` adds the event with a final and no age group yet (Schedule gives it those), off
 * removes it from one age group. An event with entries or requests is kept, because removing it would delete them. `kept` lists the changes not made, as the page keys them; when it is
 * missing next to a message, nothing was saved.
 */
export async function saveEvents(competitionId: string, changes: EventChange[]): Promise<{ message?: string; kept?: string[] }> {
  const valid =
    UUID.test(competitionId) &&
    Array.isArray(changes) &&
    changes.length <= 1000 &&
    changes.every((c) => /^[A-Za-z0-9]{1,20}$/.test(c.code) && isSex(c.sex) && (c.ageGroupId === null || (!c.on && UUID.test(c.ageGroupId))))
  if (!valid) return { message: NOT_ALLOWED }
  const key = (code: string, sex: string, age: string | null) => `${code}|${sex}|${age ?? ''}`
  const adds = changes.filter((c) => c.on)
  const removes = new Set(changes.filter((c) => !c.on).map((c) => key(c.code, c.sex, c.ageGroupId)))

  const supabase = await createClient()
  if (adds.length) {
    const { data: defs } = await supabase.from('event_definitions').select('code, category, only_sex').in('code', [...new Set(adds.map((c) => c.code))])
    const allowed = new Map((defs ?? []).map((d) => [d.code, d]))
    if (!adds.every((c) => allowed.has(c.code) && eventAllowed(allowed.get(c.code)!, c.sex))) return { message: 'One of those events is not held for that gender. Reload the page and try again.' }
    // An event that already has age groups stays as it is: it must not get a second copy without one.
    const { data: there, error: unread } = await supabase.from('competition_events').select('event_code, sex').eq('competition_id', competitionId)
    if (unread) return { message: NOT_ALLOWED }
    const held = new Set(there.map((e) => `${e.event_code}|${e.sex}`))
    const { error } = await supabase.from('competition_events').upsert(
      adds.filter((c) => !held.has(`${c.code}|${c.sex}`)).map((c) => ({ competition_id: competitionId, event_code: c.code, sex: c.sex, age_group_id: null })),
      { onConflict: 'competition_id,event_code,sex,age_group_id', ignoreDuplicates: true },
    )
    if (error) return { message: NOT_ALLOWED }
  }

  const kept: string[] = []
  const names: string[] = []
  if (removes.size) {
    const { data: rows, error } = await supabase
      .from('competition_events')
      .select('id, event_code, sex, age_group_id, event_definitions(name), entries(count), registrations(status)')
      .eq('competition_id', competitionId)
    if (error) return { message: NOT_ALLOWED }
    const wanted = rows.filter((r) => removes.has(key(r.event_code, r.sex, r.age_group_id)))
    const busy = wanted.filter((r) => (r.entries[0]?.count ?? 0) > 0 || r.registrations.some((q) => q.status === 'pending'))
    for (const r of busy) {
      kept.push(key(r.event_code, r.sex, r.age_group_id))
      names.push(r.event_definitions?.name ?? r.event_code)
    }
    const free = wanted.filter((r) => !busy.includes(r)).map((r) => r.id)
    if (free.length) {
      const { data: gone, error: failed } = await supabase.from('competition_events').delete().in('id', free).select('id')
      if (failed || gone.length !== free.length) {
        refresh(competitionId)
        return { message: NOT_ALLOWED, kept: [...removes] }
      }
    }
  }

  refresh(competitionId)
  return kept.length ? { kept, message: `${names.join(', ')} ${names.length === 1 ? 'has' : 'have'} entries or requests now, so ${names.length === 1 ? 'it was' : 'they were'} not removed.` } : {}
}

/** Back to the list the Remove and Hide buttons are on. */
function meetList(competitionId: string, form: FormData, notice: string): never {
  const sex = text(form, 'g')
  redirect(`/competitions/${competitionId}/events?${isSex(sex) ? `g=${sex}&` : ''}view=meet&notice=${notice}`)
}

export async function removeEvent(form: FormData) {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(id) || !UUID.test(competitionId)) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase.from('competition_events').delete().eq('id', id).select('id')
  if (error || !data?.length) meetList(competitionId, form, 'not-allowed')
  refresh(competitionId)
  meetList(competitionId, form, 'event-removed')
}

/** Hide an event (with its rounds, start lists and results) from the public site, or show it again. */
export async function setEventHidden(form: FormData) {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  const hidden = text(form, 'hidden')
  if (!UUID.test(id) || !UUID.test(competitionId) || (hidden !== 'true' && hidden !== 'false')) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competition_events')
    .update({ hidden: hidden === 'true' })
    .eq('id', id)
    .select('id')
  if (error || !data?.length) meetList(competitionId, form, 'not-allowed')
  refresh(competitionId)
  revalidatePath(`/results/${competitionId}`, 'layout')
  meetList(competitionId, form, hidden === 'true' ? 'event-hidden' : 'event-shown')
}

/** This meet's own hurdle height for one event; empty goes back to the standard height. */
export async function setHurdleHeight(form: FormData) {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(id) || !UUID.test(competitionId)) redirect('/account')
  const cm = parseHurdle(text(form, 'height'))
  if (cm === undefined) meetList(competitionId, form, 'hurdles-wrong')

  const supabase = await createClient()
  const { data: event } = await supabase.from('competition_events').select('event_code').eq('id', id).maybeSingle()
  if (!event || !isHurdles(event.event_code)) meetList(competitionId, form, 'not-allowed')
  const { data, error } = await supabase.from('competition_events').update({ hurdle_cm: cm }).eq('id', id).select('id')
  if (error || !data?.length) meetList(competitionId, form, 'not-allowed')
  refresh(competitionId)
  revalidatePath(`/results/${competitionId}`, 'layout')
  meetList(competitionId, form, 'hurdles-saved')
}

// ---------------------------------------------------------------- use as template

/** Copies another meet's age groups, events, rounds and schedule into this meet while it has no events yet. */
export async function copySetup(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const from = text(form, 'from')
  if (!UUID.test(competitionId)) redirect('/account')
  const back = `/competitions/${competitionId}/events`
  if (!UUID.test(from)) redirect(`${back}?notice=pick-template`)

  const supabase = await createClient()
  const { error } = await supabase.rpc('copy_competition_setup', { p_from: from, p_to: competitionId })
  if (error) redirect(`${back}?notice=${error.message === 'target_not_empty' ? 'template-not-empty' : 'not-allowed'}`)
  refresh(competitionId)
  redirect(`${back}?notice=template-copied`)
}
