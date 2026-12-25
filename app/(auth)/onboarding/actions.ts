'use server'

import { redirect } from 'next/navigation'
import { readOnboarding } from '@/lib/athlete-profile'
import { NOT_REACHED, type FormState } from '@/lib/auth/form-state'
import { authUnreachable } from '@/lib/auth/unreachable'
import { safeNextPath } from '@/lib/auth/validation'
import { ATHLETE_HOME } from '@/lib/hosts'
import { uploadPhoto } from '@/lib/photos'
import { createClient } from '@/lib/supabase/server'
import { TERMS_VERSION } from '@/lib/terms'

/** Saves the athlete's details, once, together with their acceptance of the current terms. */
export async function saveOnboarding(_prev: FormState, form: FormData): Promise<FormState> {
  const accepted = form.get('terms_version') === TERMS_VERSION
  const supabase = await createClient()
  const { data, error: authError } = await supabase.auth.getUser()
  if (authUnreachable(authError)) return { status: 'error', message: NOT_REACHED, values: readOnboarding(form).values }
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
    // The picture first: the database refuses the details without one. A picture already on the account is kept.
    const photo = form.get('photo')
    if (photo !== null) {
      const result = await uploadPhoto(supabase, userId, photo)
      if (result !== 'saved')
        return { status: 'error', fieldErrors: { photo: result === 'not-a-photo' ? 'Choose a photo of yourself.' : 'Your picture could not be saved. Try again.' }, values: read.values }
    }
    // The database gives the account the athlete's name.
    const { error } = await supabase.from('athlete_profiles').insert({ user_id: userId, ...read.row, ...terms })
    if (error?.message === 'photo_required') return { status: 'error', fieldErrors: { photo: 'Add a picture of yourself to continue.' }, values: read.values }
    if (error) return { status: 'error', message: 'Your details could not be saved. Try again.', values: read.values }
  }
  redirect(safeNextPath(form.get('next')) || ATHLETE_HOME)
}
