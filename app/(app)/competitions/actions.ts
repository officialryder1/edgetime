'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { BANNER_ERRORS, checkBanner, storeBanner } from '@/lib/banners'
import { type CompetitionInput, validateCompetition } from '@/lib/competitions'
import { slugify } from '@/lib/orgs'
import { createClient } from '@/lib/supabase/server'

const UNIQUE_VIOLATION = '23505'
const SESSION_ENDED = 'Your session has ended. Sign in again.'

function readInput(form: FormData): CompetitionInput {
  return {
    profile: text(form, 'profile'),
    setting: text(form, 'setting'),
    name: text(form, 'name').replace(/\s+/g, ' '),
    searchNames: '',
    level: text(form, 'level'),
    startDate: text(form, 'startDate'),
    startTime: text(form, 'startTime'),
    endDate: text(form, 'endDate'),
    endTime: text(form, 'endTime'),
    closeDate: text(form, 'closeDate'),
    closeTime: text(form, 'closeTime'),
    // A new meet takes registrations; the Details page switches them off and holds its other names.
    registrationOpen: 'on',
    timezone: text(form, 'timezone'),
    venue: text(form, 'venue'),
    streetAddress: text(form, 'streetAddress'),
    postalCode: text(form, 'postalCode'),
    city: text(form, 'city'),
    region: text(form, 'region'),
    country: text(form, 'country').toUpperCase(),
    about: text(form, 'about'),
    contactEmail: text(form, 'contactEmail'),
    contactPhone: text(form, 'contactPhone'),
    streamUrl: text(form, 'streamUrl'),
    sponsorName: text(form, 'sponsorName'),
    sponsorUrl: text(form, 'sponsorUrl'),
    sponsorAbout: text(form, 'sponsorAbout'),
    sponsorEmail: text(form, 'sponsorEmail'),
    sponsorPhone: text(form, 'sponsorPhone'),
    sponsorFacebook: text(form, 'sponsorFacebook'),
    sponsorX: text(form, 'sponsorX'),
    sponsorInstagram: text(form, 'sponsorInstagram'),
    sponsorLinkedin: text(form, 'sponsorLinkedin'),
    hideScratched: text(form, 'hideScratched'),
    ageCounted: text(form, 'ageCounted'),
    ageDate: text(form, 'ageDate'),
  }
}

/** Org admins create a competition as a draft; RLS refuses anyone else. */
export async function createCompetition(_prev: FormState, form: FormData): Promise<FormState> {
  const organizationId = text(form, 'organization_id')
  const input = readInput(form)
  const values = { ...input }
  if (!UUID.test(organizationId)) return { status: 'error', message: 'This organization could not be found.', values }

  const checked = validateCompetition(input)
  // The banner is optional on create; a bad file is refused before anything is saved.
  const file = form.get('banner')
  const bytes = file instanceof File && file.size > 0 ? new Uint8Array(await file.arrayBuffer()) : null
  const banner = bytes ? checkBanner(bytes) : null
  const bannerError = banner && !banner.ok ? BANNER_ERRORS[banner.error] : undefined
  if (!checked.ok || bannerError) {
    return { status: 'error', fieldErrors: { ...(checked.ok ? {} : checked.fieldErrors), ...(bannerError && { banner: bannerError }) }, values }
  }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { status: 'error', message: SESSION_ENDED, values }

  // The web-address name must be unique across EdgeTime; add a short suffix if it is taken.
  const base = slugify(checked.row.name)
  let created: { id: string } | null = null
  for (let attempt = 0; attempt < 4 && !created; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`
    const { data, error } = await supabase
      .from('competitions')
      .insert({ ...checked.row, accept_automatically: checked.row.registration_open, organization_id: organizationId, slug })
      .select('id')
      .single()
    if (data) created = data
    else if (error?.code !== UNIQUE_VIOLATION) {
      const message =
        error?.code === '42501'
          ? 'Only this organization’s admins can create competitions.'
          : 'The competition could not be created. Try again.'
      return { status: 'error', message, values }
    }
  }
  if (!created) return { status: 'error', message: 'The competition could not be created. Try again.', values }

  if (bytes && banner?.ok) {
    // The competition exists now; a failed upload sends the organizer to the Details page to try again.
    const failed = await storeBanner(supabase, created.id, bytes, banner, null)
    if (failed) redirect(`/competitions/${created.id}/details?banner=${failed}#image`)
  }

  // "Use as template": the events, age groups and schedule of the meet it was started from.
  const template = text(form, 'template')
  let notice = 'created'
  if (UUID.test(template)) {
    const { error } = await supabase.rpc('copy_competition_setup', { p_from: template, p_to: created.id })
    notice = error ? 'created-without-events' : 'created-from-template'
    // Copying brings the old meet's age rule along; the one just chosen on the form wins.
    if (!error) await supabase.from('competitions').update({ age_counted: checked.row.age_counted, age_date: checked.row.age_date }).eq('id', created.id)
  }

  revalidatePath(`/organizations/${organizationId}`)
  redirect(`/competitions/${created.id}?notice=${notice}`)
}

const STATUS_CHANGES = {
  publish: { status: 'published', notice: 'published' },
  unpublish: { status: 'draft', notice: 'unpublished' },
  cancel: { status: 'cancelled', notice: 'cancelled' },
  restore: { status: 'draft', notice: 'restored' },
} as const

/** Publish, move back to draft, cancel or restore. The database refuses publishing for unverified organizations. */
export async function changeCompetitionStatus(form: FormData) {
  const id = text(form, 'id')
  const change = STATUS_CHANGES[text(form, 'change') as keyof typeof STATUS_CHANGES]
  if (!UUID.test(id) || !change) redirect('/account')
  const back = `/competitions/${id}${text(form, 'from') === 'details' ? '/details' : ''}`

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competitions')
    .update({ status: change.status })
    .eq('id', id)
    .select('organization_id')
  if (error?.message === 'org_not_verified') redirect(`${back}?notice=not-verified`)
  const changed = data?.[0]
  if (error || !changed) redirect(`${back}?notice=not-allowed`)

  revalidatePath(`/competitions/${id}`)
  revalidatePath(`/organizations/${changed.organization_id}`)
  redirect(`${back}?notice=${change.notice}`)
}

/** Only drafts can be deleted, and only by org admins (RLS). Public ones are cancelled instead. */
export async function deleteCompetition(form: FormData) {
  const id = text(form, 'id')
  if (!UUID.test(id)) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase.from('competitions').delete().eq('id', id).select('organization_id, name')
  const deleted = data?.[0]
  if (error || !deleted) redirect(`/competitions/${id}/details?notice=not-allowed`)

  revalidatePath(`/organizations/${deleted.organization_id}`)
  redirect(`/organizations/${deleted.organization_id}?notice=competition-deleted`)
}
