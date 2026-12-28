'use server'

// An organization's clubs and athletes. RLS lets its org admins, managers of its competitions and platform admins read
// and add them; only platform admins change or delete an athlete. Every action re-checks input on the server.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { listName, validateAthlete, validateClub } from '@/lib/athletes'
import { athleteKey, readUpload, type ImportState } from '@/lib/athlete-import'
import { clubKey } from '@/lib/clubs'
import { createClient } from '@/lib/supabase/server'
import { allRows } from '@/lib/all-rows'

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
    message: `Added ${listName(checked.row.first_name, checked.row.last_name)}.`,
    values: { countryCode: values.countryCode, clubId: values.clubId },
  }
}

export async function updateAthlete(_prev: FormState, form: FormData): Promise<FormState> {
  const orgId = text(form, 'organization_id')
  const id = text(form, 'id')
  const values = athleteInput(form)
  if (!UUID.test(orgId) || !UUID.test(id)) return { status: 'error', message: NOT_ALLOWED, values }
  const checked = validateAthlete(values, today(), false)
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
  if (error?.code === '23505') return { status: 'error', message: `${checked.name} is already on your list.`, values }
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

/**
 * Adds athletes from a CSV file to the registry. Nothing is saved if any row has a problem; athletes already
 * in the registry (same name and date of birth) are skipped; clubs are matched by name or short name, and
 * clubs not yet in the registry are created.
 */
export async function importAthletes(_prev: ImportState, form: FormData): Promise<ImportState> {
  const orgId = text(form, 'organization_id')
  if (!UUID.test(orgId)) return { status: 'error', message: NOT_ALLOWED }
  const read = await readUpload(form, today())
  if ('error' in read) return { status: 'error', message: read.error }
  if (read.problems.length) return { status: 'error', message: 'Nothing was added. Fix these rows and choose the file again.', problems: read.problems }

  const supabase = await createClient()
  const [existing, { data: clubs }] = await Promise.all([
    allRows((from, to) => supabase.from('athletes').select('first_name, last_name, date_of_birth').eq('organization_id', orgId).order('id').range(from, to)).catch(() => null),
    supabase.from('clubs').select('id, name, short_name').eq('organization_id', orgId),
  ])
  if (!existing) return { status: 'error', message: NOT_ALLOWED }
  const known = new Set(existing.map(athleteKey))
  const fresh = read.athletes.filter((a) => !known.has(athleteKey(a)))

  const clubId = new Map<string, string>()
  for (const c of clubs ?? []) for (const n of [c.short_name, c.name]) if (n) clubId.set(clubKey(n), c.id)
  const newClubs = new Map<string, string>()
  for (const { club } of fresh) if (club && !clubId.has(clubKey(club)) && !newClubs.has(clubKey(club))) newClubs.set(clubKey(club), club)
  const missing = [...newClubs.values()]
  if (missing.length) {
    const { data: org } = await supabase.from('organizations').select('country_code').eq('id', orgId).maybeSingle()
    const { data: made, error } = await supabase
      .from('clubs')
      .insert(missing.map((name) => ({ organization_id: orgId, name, country_code: org?.country_code ?? null })))
      .select('id, name')
    if (error) return { status: 'error', message: 'Nothing was added: a club name could not be saved (club names need 2 to 80 characters).' }
    for (const c of made ?? []) clubId.set(clubKey(c.name), c.id)
  }

  if (fresh.length) {
    const { error } = await supabase.from('athletes').insert(
      fresh.map(({ club, ...a }) => ({ ...a, organization_id: orgId, club_id: club ? (clubId.get(clubKey(club)) ?? null) : null })),
    )
    if (error) return { status: 'error', message: NOT_ALLOWED }
  }

  revalidatePath(`/organizations/${orgId}/athletes`)
  const skipped = read.athletes.length - fresh.length
  return {
    status: 'success',
    message:
      `Added ${fresh.length} athlete${fresh.length === 1 ? '' : 's'}.` +
      (skipped ? ` ${skipped} already in the registry ${skipped === 1 ? 'was' : 'were'} skipped.` : '') +
      (missing.length ? ` New club${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.` : ''),
  }
}
