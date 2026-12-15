'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { BANNER_BUCKET, checkBanner } from '@/lib/banners'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Puts a new banner on a competition; Storage and RLS let only its managers write. The old file is removed. */
export async function uploadBanner(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const back = `/competitions/${id}/edit`
  const file = form.get('banner')
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array()
  const checked = checkBanner(bytes)
  if (!checked.ok) redirect(`${back}?banner=${checked.error}`)

  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('banner_path').eq('id', id).maybeSingle()
  if (!c) redirect('/competitions')
  const path = `${id}/${randomUUID()}.${checked.ext}`
  const { error: upload } = await supabase.storage.from(BANNER_BUCKET).upload(path, bytes, { contentType: checked.type, cacheControl: '31536000' })
  if (upload) redirect(`${back}?banner=upload`)
  const { data: saved } = await supabase.from('competitions').update({ banner_path: path }).eq('id', id).select('id')
  if (!saved?.length) {
    await supabase.storage.from(BANNER_BUCKET).remove([path])
    redirect(`${back}?banner=denied`)
  }
  if (c.banner_path) await supabase.storage.from(BANNER_BUCKET).remove([c.banner_path])

  revalidatePath('/', 'layout')
  redirect(`${back}?banner=saved`)
}

export async function removeBanner(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('banner_path').eq('id', id).maybeSingle()
  if (c?.banner_path) {
    const { data: saved } = await supabase.from('competitions').update({ banner_path: null }).eq('id', id).select('id')
    if (saved?.length) await supabase.storage.from(BANNER_BUCKET).remove([c.banner_path])
  }
  revalidatePath('/', 'layout')
  redirect(`/competitions/${id}/edit?banner=removed`)
}
