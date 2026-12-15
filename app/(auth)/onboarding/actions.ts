'use server'

import { redirect } from 'next/navigation'
import { readOnboarding } from '@/lib/athlete-profile'
import type { FormState } from '@/lib/auth/form-state'
import { safeNextPath } from '@/lib/auth/validation'
import { ATHLETE_HOME } from '@/lib/hosts'
import { createClient } from '@/lib/supabase/server'
import { TERMS_VERSION } from '@/lib/terms'

/** Saves the athlete's details together with their acceptance of the current terms. */
export async function saveOnboarding(_prev: FormState, form: FormData): Promise<FormState> {
  const read = readOnboarding(form)
  if (!read.ok) return { status: 'error', fieldErrors: read.fieldErrors, values: read.values }
  if (form.get('terms_version') !== TERMS_VERSION) {
    return { status: 'error', message: 'Read and accept the terms to continue.', values: read.values }
  }

  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/sign-in?notice=session-ended&next=/onboarding')
  const userId = data.user.id

  const row = { ...read.row, terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() }
  const { data: existing } = await supabase.from('athlete_profiles').select('user_id').eq('user_id', userId).maybeSingle()
  const { error } = existing
    ? await supabase.from('athlete_profiles').update(row).eq('user_id', userId)
    : await supabase.from('athlete_profiles').insert({ user_id: userId, ...row })
  if (error) {
    const message =
      error.message === 'details_locked'
        ? 'Your name, date of birth and category are locked because you have asked to enter a competition. Ask the organizer to correct them.'
        : 'Your details could not be saved. Try again.'
    return { status: 'error', message, values: read.values }
  }

  await supabase.from('profiles').update({ full_name: `${row.first_name} ${row.last_name}` }).eq('id', userId)
  redirect(safeNextPath(form.get('next')) || ATHLETE_HOME)
}
