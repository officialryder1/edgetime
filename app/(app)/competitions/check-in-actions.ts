'use server'

// Call-room check-in (migration 20270213000000). mark_check_in decides who may mark entries, and that an official's mark is final.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Saved } from '@/app/(app)/competitions/result-actions'
import { text, UUID } from '@/lib/auth/validation'
import type { CheckMark } from '@/lib/check-in'
import { createClient } from '@/lib/supabase/server'

const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'

/** Turns check-in on or off for a meet (managers only, by RLS). */
export async function setCheckInMode(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const on = text(form, 'on') === 'true'
  if (!UUID.test(competitionId)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase.from('competitions').update({ check_in: on }).eq('id', competitionId).select('id')
  if (error || !data?.length) redirect(`/competitions/${competitionId}/check-in?notice=not-allowed`)
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  redirect(`/competitions/${competitionId}/check-in?notice=${on ? 'on' : 'off'}`)
}

const REFUSED: Record<string, string> = {
  scratched: 'Scratched: not marked.',
  locked: 'Already marked. A manager or head official can correct it.',
  not_open_yet: 'Check-in is not open yet. A manager or head official can still do it.',
  unmarked: 'Someone in this event is still not marked. Reload the page to see who.',
  closed: 'Check-in has closed. A manager or head official can still do it.',
}

/** Marks one entry here or absent, or (managers and head officials) clears the mark. The board keeps the tap itself, so a phone in the call room need not load the page again. */
export async function checkIn(competitionId: string, entryId: string, mark: CheckMark | null): Promise<Saved> {
  if (!UUID.test(competitionId) || !UUID.test(entryId) || (mark !== null && mark !== 'in' && mark !== 'absent')) return { message: 'Not saved.' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('mark_check_in', { p_entry: entryId, p_mark: mark ?? undefined })
  return error ? { message: REFUSED[error.message] ?? 'Not saved. Try again.' } : {}
}

/** The call room is done with one event: everyone is marked, and the absent count as DNS. */
export async function saveCheckIn(competitionId: string, eventId: string): Promise<Saved> {
  if (!UUID.test(competitionId) || !UUID.test(eventId)) return { message: 'Not saved.' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('save_check_in', { p_event: eventId })
  if (error) return { message: REFUSED[error.message] ?? 'Not saved. Try again.' }
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  return {}
}

/** When check-in opens and closes, in minutes before the start, for one event or (null) every event of the meet. RLS lets managers only. */
export async function saveCheckInTimes(competitionId: string, eventId: string | null, times: { opens?: string; closes?: string }): Promise<Saved> {
  if (!UUID.test(competitionId) || (eventId !== null && !UUID.test(eventId))) return { message: NOT_ALLOWED }
  const values: { check_in_opens?: number | null; check_in_closes?: number | null } = {}
  for (const [field, typed] of [['check_in_opens', times.opens], ['check_in_closes', times.closes]] as const) {
    if (typed === undefined) continue
    const minutes = String(typed).trim()
    if (minutes && (!/^\d{1,4}$/.test(minutes) || Number(minutes) > 1440)) return { message: 'Write whole minutes, up to 1440 (one day), or leave it empty for no limit.' }
    values[field] = minutes ? Number(minutes) : null
  }
  const supabase = await createClient()
  const all = supabase.from('competition_events').update(values).eq('competition_id', competitionId)
  const { data, error } = await (eventId ? all.eq('id', eventId) : all).select('id')
  if (error?.code === '23514') return { message: 'Check-in must open before it closes: the opening number is the bigger one, such as 60 and 15.' }
  if (error || !data?.length) return { message: NOT_ALLOWED }
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  return {}
}

/**
 * When the call room closes: scratches every entry in one event that is still entered and not checked in.
 * Managers only (the entries update policy); each can be restored on the Entries page.
 */
export async function scratchNoShows(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'competition_event_id')
  if (!UUID.test(competitionId) || !UUID.test(eventId)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('entries')
    .update({ status: 'scratched' })
    .eq('competition_id', competitionId)
    .eq('competition_event_id', eventId)
    .eq('status', 'entered')
    .is('checked_in_at', null)
    .select('id')
  const back = `/competitions/${competitionId}/check-in?event=${eventId}&`
  if (error) redirect(`${back}notice=not-allowed`)
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  redirect(`${back}notice=no-shows&n=${data?.length ?? 0}`)
}
