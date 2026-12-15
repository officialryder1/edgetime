'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The registration page for the account holder, or for one of their athletes (?for=).
function pageFor(competitionId: string, athlete: string) {
  return `/register/${competitionId}${athlete ? `?for=${athlete}&` : '?'}`
}

/** Sends the request for the ticked events; the database checks deadline, eligibility and whose athlete it is. */
export async function requestEntries(form: FormData) {
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(competitionId)) redirect('/feed')
  const athlete = UUID.test(text(form, 'athlete')) ? text(form, 'athlete') : ''
  const events = form.getAll('event').filter((v): v is string => typeof v === 'string' && UUID.test(v))
  const back = pageFor(competitionId, athlete)
  if (events.length === 0) redirect(`${back}error=choose_events`)

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('register_for_events', {
    p_competition: competitionId,
    p_events: events,
    ...(athlete ? { p_athlete: athlete } : {}),
  })
  if (error) redirect(`${back}error=${encodeURIComponent(error.message)}`)
  revalidatePath(`/register/${competitionId}`)
  redirect(`${back}sent=${data ?? 0}`)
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
