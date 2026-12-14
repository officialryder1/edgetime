'use server'

// An organization's clubs and athletes. RLS lets only its org admins, managers of its competitions and
// platform admins read or change them; every action re-checks input on the server.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text } from '@/lib/auth/validation'
import { validateAthlete, validateClub } from '@/lib/athletes'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_ALLOWED = 'That change was not made. You may not have permission to manage this organization’s athletes.'

function today() {
  return new Date().toISOString().slice(0, 10)
}

function athleteInput(form: FormData) {
  return {
    firstName: text(form, 'firstName'),
    lastName: text(form, 'lastName'),
    sex: text(form, 'sex'),
    dateOfBirth: text(form, 'dateOfBirth'),
    countryCode: text(form, 'countryCode'),
    clubId: text(form, 'clubId'),
  }
}

export async function addAthlete(_prev: FormState, form: FormData): Promise<FormState> {
  const orgId = text(form, 'organization_id')
  const values = athleteInput(form)
  if (!UUID.test(orgId)) return { status: 'error', message: NOT_ALLOWED, values }
  const checked = validateAthlete(values, today())
  if (!checked.ok) return { status: 'error', fieldErrors: checked.fieldErrors, values }

  const supabase = await createClient()
  const { error } = await supabase.from('athletes').insert({ ...checked.row, organization_id: orgId })
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  revalidatePath(`/organizations/${orgId}/athletes`)
  // Keep the country and club for the next athlete: organizers usually enter a club's squad in one go.
  return {
    status: 'success',
    message: `Added ${checked.row.first_name} ${checked.row.last_name}.`,
    values: { countryCode: values.countryCode, clubId: values.clubId },
  }
}

export async function updateAthlete(_prev: FormState, form: FormData): Promise<FormState> {
  const orgId = text(form, 'organization_id')
  const id = text(form, 'id')
  const values = athleteInput(form)
  if (!UUID.test(orgId) || !UUID.test(id)) return { status: 'error', message: NOT_ALLOWED, values }
  const checked = validateAthlete(values, today())
  if (!checked.ok) return { status: 'error', fieldErrors: checked.fieldErrors, values }

  const supabase = await createClient()
  const { data, error } = await supabase.from('athletes').update(checked.row).eq('id', id).select('id')
  if (error || !data?.length) return { status: 'error', message: NOT_ALLOWED, values }

  revalidatePath(`/organizations/${orgId}/athletes`)
  redirect(`/organizations/${orgId}/athletes?notice=athlete-saved`)
}

export async function deleteAthlete(form: FormData) {
  const orgId = text(form, 'organization_id')
  const id = text(form, 'id')
  if (!UUID.test(orgId) || !UUID.test(id)) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase.from('athletes').delete().eq('id', id).select('id')
  if (error?.code === '23503') redirect(`/organizations/${orgId}/athletes/${id}?notice=has-entries`)
  if (error || !data?.length) redirect(`/organizations/${orgId}/athletes?notice=not-allowed`)
  revalidatePath(`/organizations/${orgId}/athletes`)
  redirect(`/organizations/${orgId}/athletes?notice=athlete-deleted`)
}

export async function addClub(_prev: FormState, form: FormData): Promise<FormState> {
  const orgId = text(form, 'organization_id')
  const values = { name: text(form, 'name'), shortName: text(form, 'shortName') }
  if (!UUID.test(orgId)) return { status: 'error', message: NOT_ALLOWED, values }
  const checked = validateClub(values.name, values.shortName)
  if (!checked.ok) return { status: 'error', fieldErrors: checked.fieldErrors, values }

  const supabase = await createClient()
  const { data: org } = await supabase.from('organizations').select('country_code').eq('id', orgId).maybeSingle()
  const { error } = await supabase
    .from('clubs')
    .insert({ organization_id: orgId, name: checked.name, short_name: checked.shortName, country_code: org?.country_code ?? null })
  if (error?.code === '23505') return { status: 'error', message: `There is already a club called ${checked.name}.`, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  revalidatePath(`/organizations/${orgId}/athletes`)
  return { status: 'success', message: `Added ${checked.name}.` }
}

export async function removeClub(form: FormData) {
  const orgId = text(form, 'organization_id')
  const id = text(form, 'id')
  if (!UUID.test(orgId) || !UUID.test(id)) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase.from('clubs').delete().eq('id', id).select('id')
  if (error || !data?.length) redirect(`/organizations/${orgId}/athletes?notice=not-allowed`)
  revalidatePath(`/organizations/${orgId}/athletes`)
  redirect(`/organizations/${orgId}/athletes?notice=club-removed`)
}
