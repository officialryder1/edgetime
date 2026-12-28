'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { text, UUID, validateEmail } from '@/lib/auth/validation'
import { ORG_ROLES, ROLE_LABELS, type AppRole } from '@/lib/orgs'

const GRANTABLE: AppRole[] = ['platform_admin', ...ORG_ROLES]

export async function grantRole(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, 'email').toLowerCase()
  const role = text(form, 'role') as AppRole
  const organizationId = text(form, 'organization_id')
  const values = { email, role, organization_id: organizationId }

  const needsOrg = ORG_ROLES.includes(role)
  const fieldErrors = {
    email: validateEmail(email)?.replace('your email address', 'their email address'),
    role: GRANTABLE.includes(role) ? undefined : 'Choose a role.',
    organization_id: needsOrg && !UUID.test(organizationId) ? 'Choose the organization.' : undefined,
  }
  if (Object.values(fieldErrors).some(Boolean)) return { status: 'error', fieldErrors, values }

  const { supabase } = await requirePlatformAdmin('/admin/roles')
  const { data: found, error: findError } = await supabase.rpc('admin_find_user', { p_email: email })
  if (findError) return { status: 'error', message: 'The account could not be looked up. Try again.', values }
  const person = found?.[0]
  if (!person) {
    return {
      status: 'error',
      fieldErrors: { email: 'No EdgeTime account uses this email. Ask them to create one first, then try again.' },
      values,
    }
  }

  const { error } = await supabase
    .from('role_assignments')
    .insert({ user_id: person.id, role, organization_id: needsOrg ? organizationId : null })
  if (error?.code === '23505') {
    return { status: 'error', message: `${person.full_name || email} already has this role.`, values }
  }
  if (error) return { status: 'error', message: 'The role could not be granted. Try again.', values }

  revalidatePath('/admin/roles')
  return {
    status: 'success',
    message: `${ROLE_LABELS[role]} granted to ${person.full_name || email}.`,
    values: { email: '', role, organization_id: organizationId },
  }
}

export async function revokeRole(form: FormData) {
  const id = form.get('id')
  if (typeof id !== 'string' || !UUID.test(id)) return
  const { supabase, user } = await requirePlatformAdmin('/admin/roles')

  // Never let an admin lock themselves out by removing their own platform admin role.
  const { data: row, error: unread } = await supabase.from('role_assignments').select('user_id, role').eq('id', id).maybeSingle()
  if (unread) redirect('/admin/roles?notice=not-removed')
  if (!row) return revalidatePath('/admin/roles')
  if (row.user_id === user.id && row.role === 'platform_admin') return

  const { data, error } = await supabase.from('role_assignments').delete().eq('id', id).select('id')
  revalidatePath('/admin/roles')
  if (error || !data.length) redirect('/admin/roles?notice=not-removed')
}
