'use server'

import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/auth/form-state'
import { text, validateFullName, validatePhone } from '@/lib/auth/validation'
import { checkBanner } from '@/lib/banners'
import { PHOTO_BUCKET } from '@/lib/photos'
import { createClient } from '@/lib/supabase/server'

const LOCKED = 'This is already saved and locked. Contact support to change it.'

export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const fullName = text(form, 'full_name')
  const phone = text(form, 'phone')
  const values = { full_name: fullName, phone }

  const fieldErrors = { full_name: validateFullName(fullName), phone: validatePhone(phone) }
  if (Object.values(fieldErrors).some(Boolean)) return { status: 'error', fieldErrors, values }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { status: 'error', message: 'Your session has ended. Sign in again.', values }

  // RLS limits this to the caller's own row; column grants limit it to these two fields.
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, phone: phone || null })
    .eq('id', userData.user.id)
  if (error) return { status: 'error', message: 'Your details could not be saved. Try again.', values }

  revalidatePath('/account')
  revalidatePath('/profile')
  return { status: 'success', message: 'Saved.', values }
}

/** An athlete's phone number, given once; the database refuses a second change. */
export async function savePhone(_prev: FormState, form: FormData): Promise<FormState> {
  const phone = text(form, 'phone')
  const values = { phone }
  const problem = phone ? validatePhone(phone) : 'Enter your phone number.'
  if (problem) return { status: 'error', fieldErrors: { phone: problem }, values }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { status: 'error', message: 'Your session has ended. Sign in again.', values }
  const { error } = await supabase.from('profiles').update({ phone }).eq('id', userData.user.id)
  if (error) return { status: 'error', message: error.message === 'details_locked' ? LOCKED : 'Your phone number could not be saved. Try again.', values }
  revalidatePath('/', 'layout')
  return { status: 'success' }
}

/** Saves the picture under the account's own id. Storage lets an athlete add one, never replace it. */
export async function savePhoto(_prev: FormState, form: FormData): Promise<FormState> {
  const file = form.get('photo')
  const checked = file instanceof File ? checkBanner(new Uint8Array(await file.arrayBuffer())) : null
  if (!(file instanceof File) || !checked?.ok || checked.type !== 'image/jpeg') return { status: 'error', message: 'Choose a photo to use.' }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { status: 'error', message: 'Your session has ended. Sign in again.' }
  const photos = supabase.storage.from(PHOTO_BUCKET)
  // Clears an organizer's old picture. For an athlete the bucket's rules make this do nothing.
  await photos.remove([userData.user.id])
  const { error } = await photos.upload(userData.user.id, file, { contentType: 'image/jpeg' })
  if (error) return { status: 'error', message: /exists/i.test(error.message) ? LOCKED : 'Your picture could not be saved. Try again.' }
  revalidatePath('/', 'layout')
  return { status: 'success' }
}
