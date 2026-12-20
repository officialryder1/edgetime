'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text } from '@/lib/auth/validation'
import { BANNER_BUCKET, checkBanner, storeBanner } from '@/lib/banners'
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
  const failed = await storeBanner(supabase, id, bytes, checked, c.banner_path)
  if (failed) redirect(`${back}?banner=${failed}`)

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

/** Puts the sponsor's logo on a competition, with the same checks and storage as the banner. */
export async function uploadSponsorLogo(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const back = `/competitions/${id}/edit`
  const file = form.get('logo')
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array()
  const checked = checkBanner(bytes)
  if (!checked.ok) redirect(`${back}?logo=${checked.error}#sponsor-logo`)

  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('sponsor_logo_path').eq('id', id).maybeSingle()
  if (!c) redirect('/competitions')
  const failed = await storeBanner(supabase, id, bytes, checked, c.sponsor_logo_path, 'sponsor_logo_path')
  if (failed) redirect(`${back}?logo=${failed}#sponsor-logo`)

  revalidatePath('/', 'layout')
  redirect(`${back}?logo=saved#sponsor-logo`)
}

export async function removeSponsorLogo(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('sponsor_logo_path').eq('id', id).maybeSingle()
  if (c?.sponsor_logo_path) {
    const { data: saved } = await supabase.from('competitions').update({ sponsor_logo_path: null }).eq('id', id).select('id')
    if (saved?.length) await supabase.storage.from(BANNER_BUCKET).remove([c.sponsor_logo_path])
  }
  revalidatePath('/', 'layout')
  redirect(`/competitions/${id}/edit?logo=removed#sponsor-logo`)
}
