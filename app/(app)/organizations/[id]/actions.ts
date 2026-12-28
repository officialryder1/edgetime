'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { requireViewer } from '@/lib/auth/session'
import { text, UUID, validateEmail } from '@/lib/auth/validation'
import { sendEmail } from '@/lib/email'
import { invitationEmail } from '@/lib/email-templates'
import { INVITE_DAYS, TOO_MANY_INVITES, newInviteToken } from '@/lib/invitations'
import { ORG_ROLES, ROLE_LABELS, type AppRole } from '@/lib/orgs'
import { siteOrigin } from '@/lib/site-origin'

/**
 * Creates an invitation, emails it when email is set up, and returns its link once. The answer never
 * depends on whether the email already has an EdgeTime account, so the form cannot be used to find out
 * who is registered. `emailed` is 'yes', 'no' (email not set up) or 'failed'.
 */
export async function createInvitation(_prev: FormState, form: FormData): Promise<FormState> {
  const organizationId = text(form, 'organization_id')
  const email = text(form, 'email').toLowerCase()
  const role = text(form, 'role') as AppRole
  const values = { email, role }

  if (!UUID.test(organizationId)) return { status: 'error', message: 'Something went wrong. Reload the page and try again.', values }
  const fieldErrors = {
    email: validateEmail(email)?.replace('your email address', 'their email address'),
    role: ORG_ROLES.includes(role) ? undefined : 'Choose a role.',
  }
  if (Object.values(fieldErrors).some(Boolean)) return { status: 'error', fieldErrors, values }

  const path = `/organizations/${organizationId}`
  const { supabase } = await requireViewer(path)

  const { token, hash } = newInviteToken()
  const { error } = await supabase
    .from('invitations')
    .insert({ organization_id: organizationId, email, role, token_hash: hash })
  if (error?.code === '42501') {
    return { status: 'error', message: 'Only this organization’s admins can invite people.', values }
  }
  if (error) return { status: 'error', message: error.message === 'too_many_invitations' ? TOO_MANY_INVITES : 'The invitation could not be created. Try again.', values }

  // A fresh invite replaces any open one to the club for the same person, so only the newest link works. Those to its meets stay.
  await supabase
    .from('invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('organization_id', organizationId)
    .is('competition_id', null)
    .eq('email', email)
    .neq('token_hash', hash)
    .is('accepted_at', null)
    .is('revoked_at', null)

  const origin = await siteOrigin()
  const link = `${origin}/invite/${token}`
  const { data: org } = await supabase.from('organizations').select('name').eq('id', organizationId).maybeSingle()
  const sent = await sendEmail(
    email,
    invitationEmail({ organizationName: org?.name ?? 'an organization', roleLabel: ROLE_LABELS[role], link, email, days: INVITE_DAYS, origin }),
  )

  revalidatePath(path)
  return {
    status: 'success',
    values: { email, role, link, emailed: sent.ok ? 'yes' : sent.reason === 'not_configured' ? 'no' : 'failed' },
  }
}

export async function cancelInvitation(form: FormData) {
  const id = form.get('id')
  const organizationId = form.get('organization_id')
  if (typeof id !== 'string' || !UUID.test(id) || typeof organizationId !== 'string' || !UUID.test(organizationId)) return

  const path = `/organizations/${organizationId}`
  const { supabase } = await requireViewer(path)
  const { data, error } = await supabase.from('invitations').update({ revoked_at: new Date().toISOString() }).eq('id', id).select('id')
  revalidatePath(path)
  if (error || !data.length) redirect(`${path}?notice=not-cancelled`)
}

export async function removeMember(form: FormData) {
  const id = form.get('id')
  const organizationId = form.get('organization_id')
  if (typeof id !== 'string' || !UUID.test(id) || typeof organizationId !== 'string' || !UUID.test(organizationId)) return

  const path = `/organizations/${organizationId}`
  const { supabase, user } = await requireViewer(path)

  const { data: row, error: unread } = await supabase
    .from('role_assignments')
    .select('user_id, role, organization_id')
    .eq('id', id)
    .eq('organization_id', organizationId)
    .maybeSingle()
  if (unread) redirect(`${path}?notice=not-removed`)
  if (!row) return revalidatePath(path) // someone else removed them first

  // An organization always keeps at least one admin. The database makes sure of it when two are removed at the same moment.
  if (row.role === 'org_admin') {
    const { count, error } = await supabase
      .from('role_assignments')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('role', 'org_admin')
    if (error) redirect(`${path}?notice=not-removed`)
    if ((count ?? 0) <= 1) redirect(`${path}?notice=last-admin`)
  }

  const { data: gone, error } = await supabase.from('role_assignments').delete().eq('id', id).select('id')
  if (error?.message === 'last_admin') redirect(`${path}?notice=last-admin`)
  if (error || !gone.length) redirect(`${path}?notice=not-removed`)

  revalidatePath('/', 'layout')
  // Removing your own admin role means you can no longer manage this page.
  if (row.user_id === user.id && row.role === 'org_admin') redirect(path)
}
