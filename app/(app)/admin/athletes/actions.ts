'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { readOnboarding } from '@/lib/athlete-profile'
import type { FormState } from '@/lib/auth/form-state'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { text, UUID, validateEmail, validatePhone } from '@/lib/auth/validation'
import { PHOTO_BUCKET } from '@/lib/photos'

const PAGE = '/admin/athletes'

/** Finds the account by email, then opens it by id so the email never lands in an address or a log. */
export async function findAccount(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePlatformAdmin(PAGE)
  const email = text(form, 'email').toLowerCase()
  const problem = validateEmail(email)
  if (problem) return { status: 'error', fieldErrors: { email: problem }, values: { email } }
  const { data, error } = await supabase.rpc('admin_find_user', { p_email: email })
  if (error) return { status: 'error', message: 'The search did not work. Try again.', values: { email } }
  if (!data?.[0]) return { status: 'error', fieldErrors: { email: 'No account uses this email.' }, values: { email } }
  redirect(`${PAGE}?user=${data[0].id}`)
}

/** Corrects an athlete's own details, or one of a coach's athletes (`athlete`). The database records who changed what. */
export async function correctAthlete(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePlatformAdmin(PAGE)
  const read = readOnboarding(form)
  if (!read.ok) return { status: 'error', fieldErrors: read.fieldErrors, values: read.values }
  const user = text(form, 'user')
  const athlete = text(form, 'athlete')
  if (!UUID.test(user) || (athlete && !UUID.test(athlete))) return { status: 'error', message: 'Find the account again.', values: read.values }

  const { data, error } = athlete
    ? await supabase.from('managed_athletes').update(read.row).eq('id', athlete).eq('manager_id', user).select('id')
    : await supabase.from('athlete_profiles').update(read.row).eq('user_id', user).select('user_id')
  if (error || !data?.length) return { status: 'error', message: 'The correction could not be saved. Try again.', values: read.values }
  revalidatePath(PAGE)
  redirect(`${PAGE}?user=${user}&saved=1`)
}

export async function correctPhone(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePlatformAdmin(PAGE)
  const user = text(form, 'user')
  const phone = text(form, 'phone')
  const problem = validatePhone(phone)
  if (problem) return { status: 'error', fieldErrors: { phone: problem }, values: { phone } }
  if (!UUID.test(user)) return { status: 'error', message: 'Find the account again.', values: { phone } }
  const { data, error } = await supabase.from('profiles').update({ phone: phone || null }).eq('id', user).select('id')
  if (error || !data?.length) return { status: 'error', message: 'The phone number could not be saved. Try again.', values: { phone } }
  revalidatePath(PAGE)
  redirect(`${PAGE}?user=${user}&saved=1`)
}

/** Takes a picture away so the athlete can add a new one. */
export async function removePhoto(form: FormData) {
  const { supabase } = await requirePlatformAdmin(PAGE)
  const user = text(form, 'user')
  if (!UUID.test(user)) redirect(PAGE)
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).remove([user])
  revalidatePath(PAGE)
  redirect(`${PAGE}?user=${user}&${error || !data?.length ? 'failed' : 'saved'}=1`)
}
