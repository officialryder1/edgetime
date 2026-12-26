'use server'

import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/auth/form-state'
import { requireViewer } from '@/lib/auth/session'
import { text, UUID, validateEmail } from '@/lib/auth/validation'
import { COMPETITION_ROLE_INFO, isCompetitionRole, takesEvents } from '@/lib/competition-roles'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'
import { INVITE_DAYS, newInviteToken } from '@/lib/invitations'
import { siteOrigin } from '@/lib/site-origin'

const NO_RIGHT = 'You are not allowed to give or take away this role in this competition.'

/** The events ticked in an EventPicker; null for every event. */
function pickedEvents(form: FormData): string[] | null {
  if (text(form, 'scope') !== 'some') return null
  return form.getAll('event_ids').filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 500)
}

const NO_EVENTS = 'Tick at least one event, or choose every event.'

/** Invites someone to one competition by private link; the answer never reveals whether the email has an account. */
export async function inviteToCompetition(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const email = text(form, 'email').toLowerCase()
  const role = text(form, 'role')
  const events = takesEvents(role) ? pickedEvents(form) : null
  const values: Record<string, string> = { email, role, ...(events && { events: events.join(',') }) }

  if (!UUID.test(competitionId)) return { status: 'error', message: 'Something went wrong. Reload the page and try again.', values }
  const fieldErrors = {
    email: validateEmail(email)?.replace('your email address', 'their email address'),
    role: isCompetitionRole(role) ? undefined : 'Choose a role.',
    events: events?.length === 0 ? NO_EVENTS : undefined,
  }
  if (Object.values(fieldErrors).some(Boolean) || !isCompetitionRole(role)) return { status: 'error', fieldErrors, values }

  const path = `/competitions/${competitionId}/access`
  const { supabase } = await requireViewer(path)

  const { data: competition } = await supabase
    .from('competitions')
    .select('name, organization_id, organizations(name)')
    .eq('id', competitionId)
    .maybeSingle()
  if (!competition) return { status: 'error', message: 'This competition could not be found.', values }

  // A fresh invite replaces any open one for the same person here, so only the newest link works.
  await supabase
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('competition_id', competitionId)
    .eq('email', email)
    .is('accepted_at', null)
    .is('revoked_at', null)

  const { token, hash } = newInviteToken()
  const { error } = await supabase
    .from('invitations')
    .insert({ organization_id: competition.organization_id, competition_id: competitionId, email, role, event_ids: events, token_hash: hash })
  if (error?.code === '42501') return { status: 'error', message: NO_RIGHT, values }
  if (error) return { status: 'error', message: 'The invitation could not be created. Try again.', values }

  const origin = await siteOrigin()
  const link = `${origin}/invite/${token}`
  const orgName = competition.organizations?.name
  const sent = await sendEmail(
    email,
    invitationEmail({
      organizationName: orgName ? `${competition.name} (${orgName})` : competition.name,
      roleLabel: COMPETITION_ROLE_INFO[role].label,
      link,
      email,
      days: INVITE_DAYS,
      origin,
    }),
  )

  revalidatePath(path)
  return {
    status: 'success',
    values: { email, role, link, emailed: sent.ok ? 'yes' : sent.reason === 'not_configured' ? 'no' : 'failed' },
  }
}

/** Changes which events an official is for. */
export async function setRoleEvents(_prev: FormState, form: FormData): Promise<FormState> {
  const f = ids(form)
  const events = pickedEvents(form)
  if (!f) return { status: 'error', message: NO_RIGHT }
  if (events?.length === 0) return { status: 'error', message: NO_EVENTS }
  const { supabase } = await requireViewer(f.path)
  const { error } = await supabase.rpc('set_role_events', { p_role: f.id, p_events: events })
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
  await supabase
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', f.id)
    .eq('competition_id', f.competitionId)
  revalidatePath(f.path)
}

export async function removeCompetitionAccess(form: FormData) {
  const f = ids(form)
  if (!f) return
  const { supabase } = await requireViewer(f.path)
  // RLS only lets people delete roles they may grant; anything else deletes nothing.
  await supabase.from('role_assignments').delete().eq('id', f.id).eq('competition_id', f.competitionId)
  revalidatePath(f.path)
  revalidatePath('/', 'layout')
}
