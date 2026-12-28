'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text, UUID } from '@/lib/auth/validation'
import { BANNER_BUCKET, checkBanner, checkPdf, storeBanner } from '@/lib/banners'
import { createClient } from '@/lib/supabase/server'

/** Puts a new banner on a competition; Storage and RLS let only its managers write. The old file is removed. */
export async function uploadBanner(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const back = `/competitions/${id}/details`
  const file = form.get('banner')
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array()
  const checked = checkBanner(bytes)
  if (!checked.ok) redirect(`${back}?banner=${checked.error}#image`)

  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('banner_path').eq('id', id).maybeSingle()
  if (!c) redirect('/competitions')
  const failed = await storeBanner(supabase, id, bytes, checked, c.banner_path)
  if (failed) redirect(`${back}?banner=${failed}#image`)

  revalidatePath('/', 'layout')
  redirect(`${back}?banner=saved#image`)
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
  redirect(`/competitions/${id}/details?banner=removed#image`)
}

/** Puts the sponsor's logo on a competition, with the same checks and storage as the banner. */
export async function uploadSponsorLogo(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const back = `/competitions/${id}/details`
  const file = form.get('logo')
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array()
  const checked = checkBanner(bytes)
  if (!checked.ok) redirect(`${back}?logo=${checked.error}#sponsor`)

  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('sponsor_logo_path').eq('id', id).maybeSingle()
  if (!c) redirect('/competitions')
  const failed = await storeBanner(supabase, id, bytes, checked, c.sponsor_logo_path, 'sponsor_logo_path')
  if (failed) redirect(`${back}?logo=${failed}#sponsor`)

  revalidatePath('/', 'layout')
  redirect(`${back}?logo=saved#sponsor`)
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
  redirect(`/competitions/${id}/details?logo=removed#sponsor`)
}

/** Puts an information PDF on the meet's public page, stored as the banner is. */
export async function uploadInfoPdf(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const back = `/competitions/${id}/details`
  const file = form.get('pdf')
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array()
  const checked = checkPdf(bytes)
  if (!checked.ok) redirect(`${back}?pdf=${checked.error}#information`)

  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('info_pdf_path').eq('id', id).maybeSingle()
  if (!c) redirect('/competitions')
  const failed = await storeBanner(supabase, id, bytes, checked, c.info_pdf_path, 'info_pdf_path')
  if (failed) redirect(`${back}?pdf=${failed}#information`)

  revalidatePath('/', 'layout')
  redirect(`${back}?pdf=saved#information`)
}

export async function removeInfoPdf(form: FormData) {
  const id = text(form, 'competition_id')
  if (!UUID.test(id)) redirect('/competitions')
  const supabase = await createClient()
  const { data: c } = await supabase.from('competitions').select('info_pdf_path').eq('id', id).maybeSingle()
  if (c?.info_pdf_path) {
    const { data: saved } = await supabase.from('competitions').update({ info_pdf_path: null }).eq('id', id).select('id')
    if (saved?.length) await supabase.storage.from(BANNER_BUCKET).remove([c.info_pdf_path])
  }
  revalidatePath('/', 'layout')
  redirect(`/competitions/${id}/details?pdf=removed#information`)
}
