'use server'

// Call-room check-in (migration 20270106000000_check_in). set_check_in decides who may check entries in.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

/** Checks one entry in or out; the button shows the saved state. */
export async function checkIn(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const entryId = text(form, 'entry_id')
  const wanted = text(form, 'in') === 'true'
  if (!UUID.test(competitionId) || !UUID.test(entryId)) return { status: 'error', message: 'Not saved.' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_check_in', { p_entry: entryId, p_in: wanted })
  if (error) return { status: 'error', message: error.message === 'scratched' ? 'Scratched: not checked in.' : 'Not saved. Try again.', values: { in: String(!wanted) } }
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  return { status: 'success', values: { in: String(wanted) } }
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
