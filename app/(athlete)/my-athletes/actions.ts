'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { readOnboarding } from '@/lib/athlete-profile'
import { athleteKey, readUpload, type ImportState } from '@/lib/athlete-import'
import type { FormState } from '@/lib/auth/form-state'
import { safeNextPath, text } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Adds an athlete to the coach's list, or saves changes to one (RLS keeps it to the coach's own). */
export async function saveManagedAthlete(_prev: FormState, form: FormData): Promise<FormState> {
  const read = readOnboarding(form)
  if (!read.ok) return { status: 'error', fieldErrors: read.fieldErrors, values: read.values }
  const id = text(form, 'id')
  const next = safeNextPath(form.get('next'))

  const supabase = await createClient()
  const { data, error } = UUID.test(id)
    ? await supabase.from('managed_athletes').update(read.row).eq('id', id).select('id')
    : await supabase.from('managed_athletes').insert(read.row).select('id')
  if (error || !data?.length) {
    const message =
      error?.message === 'details_locked'
        ? 'Their name, date of birth and category are locked because they have been entered in a competition. Ask the organizer to correct them.'
        : 'The athlete could not be saved. Try again.'
    return { status: 'error', message, values: read.values }
  }

  revalidatePath('/my-athletes')
  redirect(`/my-athletes?${UUID.test(id) ? 'saved' : 'added'}=1${next ? `&next=${encodeURIComponent(next)}` : ''}`)
}

/** Removes an athlete from the list; refused while one of their entry requests is waiting or accepted. */
export async function removeManagedAthlete(form: FormData) {
  const id = text(form, 'id')
  if (!UUID.test(id)) redirect('/my-athletes')
  const supabase = await createClient()
  const { data } = await supabase.from('managed_athletes').delete().eq('id', id).select('id')
  revalidatePath('/my-athletes')
  redirect(`/my-athletes?${data?.length ? 'removed=1' : 'error=entered'}`)
}

/** Adds a team from a CSV file to the coach's list. Nothing is saved if any row has a problem; athletes already listed are skipped. */
export async function importManagedAthletes(_prev: ImportState, form: FormData): Promise<ImportState> {
  const read = await readUpload(form, { today: new Date().toISOString().slice(0, 10), requireDateOfBirth: true })
  if ('error' in read) return { status: 'error', message: read.error }
  if (read.problems.length) return { status: 'error', message: 'Nothing was added. Fix these rows and choose the file again.', problems: read.problems }

  const supabase = await createClient()
  const { data: existing, error: readError } = await supabase.from('managed_athletes').select('first_name, last_name, date_of_birth')
  if (readError) return { status: 'error', message: 'The athletes could not be added. Try again.' }
  const known = new Set((existing ?? []).map(athleteKey))
  const fresh = read.athletes.filter((a) => !known.has(athleteKey(a)))
  if (fresh.length) {
    const { error } = await supabase
      .from('managed_athletes')
      .insert(fresh.map((a) => ({ ...a, date_of_birth: a.date_of_birth!, country_code: a.country_code ?? 'NG' })))
    if (error) return { status: 'error', message: 'The athletes could not be added. Try again.' }
  }

  revalidatePath('/my-athletes')
  const skipped = read.athletes.length - fresh.length
  return {
    status: 'success',
    message: `Added ${fresh.length} athlete${fresh.length === 1 ? '' : 's'}.` + (skipped ? ` ${skipped} already on your list ${skipped === 1 ? 'was' : 'were'} skipped.` : ''),
  }
}
