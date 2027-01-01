'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { requireViewer } from '@/lib/auth/session'
import { text, UUID, validateEmail } from '@/lib/auth/validation'
import { categoriesOf, type Category, isCompetitionRole, officialLabel, takesEvents } from '@/lib/competition-roles'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'
import { INVITE_DAYS, TOO_MANY_INVITES, newInviteToken } from '@/lib/invitations'
import { siteOrigin } from '@/lib/site-origin'

const NO_RIGHT = 'You are not allowed to give or take away this role in this competition.'

type Picked = { events: string[] | null; groups: string[] | null }

const ticked = (form: FormData, name: string) => form.getAll(name).filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 500)

/** What an EventPicker without a category says: null events for every event. Null when nothing is chosen or ticked. */
function pickedEvents(form: FormData): Picked | null {
  if (text(form, 'scope') === 'all') return { events: null, groups: null }
  const events = ticked(form, 'event_ids')
  return events.length ? { events, groups: null } : null
}

/** What the EventPickers of these categories say together. Null when one has nothing ticked, or none was chosen: that must never read as every event. */
function pickedKinds(form: FormData, categories: readonly Category[]): Picked | null {
  const groups = categories.filter((c) => text(form, `scope_${c.value}`) === 'all').flatMap((c) => c.kinds)
  const some = categories.filter((c) => text(form, `scope_${c.value}`) === 'some').map((c) => ticked(form, `event_ids_${c.value}`))
  if (some.some((ids) => ids.length === 0) || groups.length + some.length === 0) return null
  return { events: some.length ? some.flat() : null, groups: groups.length ? groups : null }
}

/** What the form says for this role: the category dropdown with the pickers under it, or one picker. */
function pickedFor(form: FormData, role: string): Picked | null {
  // Only athletics meets show the category dropdown.
  const categories = form.has('kind') ? categoriesOf(role) : null
  if (!categories) return pickedEvents(form)
  const kind = text(form, 'kind')
  if (kind === 'all') return { events: null, groups: null }
  return pickedKinds(form, kind === 'several' ? categories : categories.filter((c) => c.value === kind))
}

const NO_EVENTS = 'Tick at least one event, or choose every event.'

/** Invites someone to one competition by private link; the answer never reveals whether the email has an account. */
export async function inviteToCompetition(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const email = text(form, 'email').toLowerCase()
  const role = text(form, 'role')
  const kind = text(form, 'kind')
  const picked = takesEvents(role) ? pickedFor(form, role) : { events: null, groups: null }
  const values: Record<string, string> = { email, role, kind, ...(picked?.events || !picked ? { events: picked?.events?.join(',') ?? '' } : {}) }

  if (!UUID.test(competitionId)) return { status: 'error', message: 'Something went wrong. Reload the page and try again.', values }
  const fieldErrors = {
    email: validateEmail(email)?.replace('your email address', 'their email address'),
    role: isCompetitionRole(role) ? undefined : 'Choose a role.',
    events: picked ? undefined : NO_EVENTS,
  }
  if (Object.values(fieldErrors).some(Boolean) || !isCompetitionRole(role) || !picked) return { status: 'error', fieldErrors, values }

  const path = `/competitions/${competitionId}/access`
  const { supabase } = await requireViewer(path)

  const { data: competition } = await supabase
    .from('competitions')
    .select('name, organization_id, organizations(name)')
    .eq('id', competitionId)
    .maybeSingle()
  if (!competition) return { status: 'error', message: 'This competition could not be found.', values }

  const { token, hash } = newInviteToken()
  const { error } = await supabase
    .from('invitations')
    .insert({ organization_id: competition.organization_id, competition_id: competitionId, email, role, event_ids: picked.events, event_groups: picked.groups, token_hash: hash })
  if (error?.code === '42501') return { status: 'error', message: NO_RIGHT, values }
  if (error) return { status: 'error', message: error.message === 'too_many_invitations' ? TOO_MANY_INVITES : 'The invitation could not be created. Try again.', values }

  // A fresh invite replaces any open one for the same person here, so only the newest link works.
  await supabase
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('competition_id', competitionId)
    .eq('email', email)
    .neq('token_hash', hash)
    .is('accepted_at', null)
    .is('revoked_at', null)

  const label = officialLabel(role, categoriesOf(role)?.find((c) => c.value === kind)?.kinds ?? [])
  const origin = await siteOrigin()
  const link = `${origin}/invite/${token}`
  const orgName = competition.organizations?.name
  const sent = await sendEmail(
    email,
    invitationEmail({
      organizationName: orgName ? `${competition.name} (${orgName})` : competition.name,
      roleLabel: label,
      link,
      email,
      days: INVITE_DAYS,
      origin,
    }),
  )

  revalidatePath(path)
  return {
    status: 'success',
    values: { email, label, link, emailed: sent.ok ? 'yes' : sent.reason === 'not_configured' ? 'no' : 'failed' },
  }
}

/** Changes which events an official is for. */
export async function setRoleEvents(_prev: FormState, form: FormData): Promise<FormState> {
  const f = ids(form)
  const picked = pickedFor(form, text(form, 'role'))
  if (!f) return { status: 'error', message: NO_RIGHT }
  if (!picked) return { status: 'error', message: NO_EVENTS }
  const { supabase } = await requireViewer(f.path)
  const { error } = await supabase.rpc('set_role_events', { p_role: f.id, p_events: picked.events, p_groups: picked.groups })
  if (error) return { status: 'error', message: error.code === '42501' ? NO_RIGHT : 'Not saved. Try again.' }
  revalidatePath(f.path)
  return { status: 'success' }
}

function ids(form: FormData) {
  const id = form.get('id')
  const competitionId = form.get('competition_id')
  if (typeof id !== 'string' || !UUID.test(id) || typeof competitionId !== 'string' || !UUID.test(competitionId)) return null
  return { id, competitionId, path: `/competitions/${competitionId}/access` }
}

export async function cancelCompetitionInvitation(form: FormData) {
  const f = ids(form)
  if (!f) return
  const { supabase } = await requireViewer(f.path)
  const { data, error } = await supabase
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', f.id)
    .eq('competition_id', f.competitionId)
    .select('id')
  revalidatePath(f.path)
  if (error || !data.length) redirect(`${f.path}?notice=not-cancelled`)
}

export async function removeCompetitionAccess(form: FormData) {
  const f = ids(form)
  if (!f) return
  const { supabase } = await requireViewer(f.path)
  // RLS only lets people delete roles they may grant; anything else deletes nothing.
  const { data, error } = await supabase.from('role_assignments').delete().eq('id', f.id).eq('competition_id', f.competitionId).select('id')
  revalidatePath('/', 'layout')
  if (error || !data.length) redirect(`${f.path}?notice=not-removed`)
}
