'use server'

// Whether a competition shows a medal table, and whether it counts clubs or the meet's own teams.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { MEDAL_TABLE_ON } from '@/lib/scoring'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Turns the medal table on or off (stored in scoring_points: not empty means on). */
export async function setMedalTable(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const on = text(form, 'medals') === 'on'
  if (!UUID.test(competitionId)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competitions')
    .update({ scoring_points: on ? [...MEDAL_TABLE_ON] : [] })
    .eq('id', competitionId)
    .select('id')
  // RLS hides the row from non-managers, so a refused update comes back empty rather than as an error.
  const notice = error || !data?.length ? 'not-allowed' : on ? 'medals-on' : 'medals-off'
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  redirect(`/competitions/${competitionId}/scoring?notice=${notice}`)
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
  redirect(`/competitions/${competitionId}/scoring?notice=${error || !data?.length ? 'not-allowed' : `by-${scoreBy}`}`)
}
