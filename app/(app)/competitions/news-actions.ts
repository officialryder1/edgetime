'use server'

// News posts on a meet's public page (migration 20270109000000_meet_page_extras). RLS lets only the meet's managers
// post, change and remove them; the form's required and maxLength stop empty or long posts before they are sent.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { POST_BODY_MAX, POST_TITLE_MAX } from '@/lib/news'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
}

/** Posts news, or saves changes to a post when the form carries its id. */
export async function savePost(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const id = text(form, 'post_id')
  if (!UUID.test(competitionId) || (id && !UUID.test(id))) redirect('/competitions')
  const back = `/competitions/${competitionId}/news`
  const title = text(form, 'title').replace(/\s+/g, ' ').trim()
  const body = text(form, 'body').trim()
  if (!title || !body || title.length > POST_TITLE_MAX || body.length > POST_BODY_MAX) redirect(`${back}?notice=too-long`)

  const supabase = await createClient()
  const { data, error } = id
    ? await supabase.from('competition_posts').update({ title, body }).eq('id', id).eq('competition_id', competitionId).select('id')
    : await supabase.from('competition_posts').insert({ competition_id: competitionId, title, body }).select('id')
  if (error || !data?.length) redirect(`${back}?notice=not-allowed`)
  refresh(competitionId)
  redirect(`${back}?notice=${id ? 'saved' : 'posted'}`)
}

export async function removePost(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const id = text(form, 'post_id')
  if (!UUID.test(competitionId) || !UUID.test(id)) redirect('/competitions')
  const supabase = await createClient()
  const { data } = await supabase.from('competition_posts').delete().eq('id', id).eq('competition_id', competitionId).select('id')
  refresh(competitionId)
  redirect(`/competitions/${competitionId}/news?notice=${data?.length ? 'removed' : 'not-allowed'}`)
}
