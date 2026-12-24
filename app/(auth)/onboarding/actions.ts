'use server'

import { redirect } from 'next/navigation'
import { readOnboarding } from '@/lib/athlete-profile'
import type { FormState } from '@/lib/auth/form-state'
import { safeNextPath } from '@/lib/auth/validation'
import { ATHLETE_HOME } from '@/lib/hosts'
import { createClient } from '@/lib/supabase/server'
import { TERMS_VERSION } from '@/lib/terms'

/** Saves the athlete's details, once, together with their acceptance of the current terms. */
export async function saveOnboarding(_prev: FormState, form: FormData): Promise<FormState> {
  const accepted = form.get('terms_version') === TERMS_VERSION
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/sign-in?notice=session-ended&next=/onboarding')
  const userId = data.user.id

  const terms = { terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() }
  const { data: existing } = await supabase.from('athlete_profiles').select('user_id').eq('user_id', userId).maybeSingle()
  if (existing) {
    // Details lock once saved; only the terms are accepted again.
    if (!accepted) return { status: 'error', message: 'Read and accept the terms to continue.' }
    const { error } = await supabase.from('athlete_profiles').update(terms).eq('user_id', userId)
    if (error) return { status: 'error', message: 'Your answer could not be saved. Try again.' }
  } else {
    const read = readOnboarding(form)
    if (!read.ok) return { status: 'error', fieldErrors: read.fieldErrors, values: read.values }
    if (!accepted) return { status: 'error', message: 'Read and accept the terms to continue.', values: read.values }
    // The database gives the account the athlete's name.
    const { error } = await supabase.from('athlete_profiles').insert({ user_id: userId, ...read.row, ...terms })
    if (error) return { status: 'error', message: 'Your details could not be saved. Try again.', values: read.values }
  }
  redirect(safeNextPath(form.get('next')) || ATHLETE_HOME)
}
