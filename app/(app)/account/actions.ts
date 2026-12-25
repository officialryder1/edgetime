'use server'

import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/auth/form-state'
import { text, validateFullName, validatePhone } from '@/lib/auth/validation'
import { uploadPhoto } from '@/lib/photos'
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
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { status: 'error', message: 'Your session has ended. Sign in again.' }
  const result = await uploadPhoto(supabase, userData.user.id, form.get('photo'))
  if (result !== 'saved') return { status: 'error', message: { 'not-a-photo': 'Choose a photo to use.', locked: LOCKED, failed: 'Your picture could not be saved. Try again.' }[result] }
  revalidatePath('/', 'layout')
  return { status: 'success' }
}
