'use server'

import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/auth/form-state'
import { text, validateFullName, validatePhone } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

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
