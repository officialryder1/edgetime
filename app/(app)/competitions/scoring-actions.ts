'use server'

// The points table a competition scores with. Only a preset's key comes from the form; the numbers come from here.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { SCORING_PRESETS } from '@/lib/scoring'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function setScoringPoints(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const preset = SCORING_PRESETS.find((p) => p.key === text(form, 'preset'))
  if (!UUID.test(competitionId)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = preset
    ? await supabase.from('competitions').update({ scoring_points: [...preset.points] }).eq('id', competitionId).select('id')
    : { data: null, error: true }
  // RLS hides the row from non-managers, so a refused update comes back empty rather than as an error.
  const notice = error || !data?.length ? 'not-allowed' : preset!.points.length ? 'scoring-on' : 'scoring-off'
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
