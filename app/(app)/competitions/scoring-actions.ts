'use server'

// Whether a competition shows a medal table and athlete points, the points per place, and whether it counts clubs or the meet's own teams.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { readPoints } from '@/lib/scoring'
import { createClient } from '@/lib/supabase/server'

/** Turns the medal table or the athlete points on or off. The points per place stay saved. */
export async function setStandings(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const part = text(form, 'part')
  const on = text(form, 'on') === 'true'
  if (!UUID.test(competitionId) || !['medals', 'points'].includes(part)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competitions')
    .update(part === 'medals' ? { medal_table: on } : { athlete_points: on })
    .eq('id', competitionId)
    .select('id')
  // RLS hides the row from non-managers, so a refused update comes back empty rather than as an error.
  const notice = error || !data?.length ? 'not-allowed' : `${part}-${on ? 'on' : 'off'}`
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  redirect(`/competitions/${competitionId}/statistics?notice=${notice}`)
}

/** Saves the points an athlete gets for each place. */
export async function savePoints(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const raw = form.getAll('points').map(String)
  const values = Object.fromEntries(raw.map((v, i) => [`p${i}`, v]))
  const read = readPoints(raw)
  if (!read.ok) return { status: 'error', message: read.message, values }
  const notAllowed: FormState = { status: 'error', message: 'The points were not saved. You may not have permission to change this competition.', values }
  if (!UUID.test(competitionId)) return notAllowed
  const supabase = await createClient()
  const { data, error } = await supabase.from('competitions').update({ scoring_points: read.points }).eq('id', competitionId).select('id')
  if (error || !data?.length) return notAllowed
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  return { status: 'success', message: 'Points saved. The athlete points below use them now.' }
}

/** Whether team standings count athletes' clubs or the meet's own teams (Teams tab). */
export async function setScoreBy(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const scoreBy = text(form, 'score_by')
  if (!UUID.test(competitionId) || !['clubs', 'teams'].includes(scoreBy)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase.from('competitions').update({ score_by: scoreBy }).eq('id', competitionId).select('id')
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  redirect(`/competitions/${competitionId}/statistics?notice=${error || !data?.length ? 'not-allowed' : `by-${scoreBy}`}`)
}
