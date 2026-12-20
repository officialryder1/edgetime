'use server'

// A meet's own teams and who is in them (migration 20270111000000_meet_teams). RLS lets only the meet's managers
// change them; the database also refuses an athlete in two teams or in a team of the other gender.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { MEET_TEAM_NAME_MAX } from '@/lib/scoring'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function done(competitionId: string, notice: string): never {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  redirect(`/competitions/${competitionId}/teams?notice=${notice}`)
}

function ids(form: FormData, ...names: string[]) {
  const values = names.map((n) => text(form, n))
  if (!values.every((v) => UUID.test(v))) redirect('/competitions')
  return values
}

export async function createTeam(form: FormData) {
  const [competitionId] = ids(form, 'competition_id')
  const name = text(form, 'name').replace(/\s+/g, ' ').trim()
  const sex = text(form, 'sex')
  if (!name || name.length > MEET_TEAM_NAME_MAX || !['women', 'men', 'mixed'].includes(sex)) done(competitionId!, 'bad-team')
  const supabase = await createClient()
  const { error } = await supabase.from('competition_teams').insert({ competition_id: competitionId!, name, sex: sex as 'women' | 'men' | 'mixed' })
  done(competitionId!, error ? (error.code === '23505' ? 'team-exists' : 'not-allowed') : 'team-added')
}

export async function renameTeam(form: FormData) {
  const [competitionId, teamId] = ids(form, 'competition_id', 'team_id')
  const name = text(form, 'name').replace(/\s+/g, ' ').trim()
  if (!name || name.length > MEET_TEAM_NAME_MAX) done(competitionId!, 'bad-team')
  const supabase = await createClient()
  const { data, error } = await supabase.from('competition_teams').update({ name }).eq('id', teamId!).eq('competition_id', competitionId!).select('id')
  done(competitionId!, error?.code === '23505' ? 'team-exists' : error || !data?.length ? 'not-allowed' : 'team-renamed')
}

export async function removeTeam(form: FormData) {
  const [competitionId, teamId] = ids(form, 'competition_id', 'team_id')
  const supabase = await createClient()
  const { data } = await supabase.from('competition_teams').delete().eq('id', teamId!).eq('competition_id', competitionId!).select('id')
  done(competitionId!, data?.length ? 'team-removed' : 'not-allowed')
}

/** Puts an athlete in a team; one already in another team of this meet moves. */
export async function addMember(form: FormData) {
  const [competitionId, teamId, athleteId] = ids(form, 'competition_id', 'team_id', 'athlete_id')
  const supabase = await createClient()
  const moved = await supabase.from('team_members').update({ team_id: teamId! }).eq('competition_id', competitionId!).eq('athlete_id', athleteId!).select('athlete_id')
  const { error } = moved.error || moved.data?.length
    ? moved
    : await supabase.from('team_members').insert({ competition_id: competitionId!, team_id: teamId!, athlete_id: athleteId! })
  done(competitionId!, error ? (error.message.includes('wrong_sex_for_team') ? 'wrong-sex' : 'not-allowed') : 'member-added')
}

export async function removeMember(form: FormData) {
  const [competitionId, athleteId] = ids(form, 'competition_id', 'athlete_id')
  const supabase = await createClient()
  const { data } = await supabase.from('team_members').delete().eq('competition_id', competitionId!).eq('athlete_id', athleteId!).select('athlete_id')
  done(competitionId!, data?.length ? 'member-removed' : 'not-allowed')
}
