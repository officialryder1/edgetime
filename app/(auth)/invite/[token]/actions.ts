'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { ACCEPT_ERRORS, isInviteTokenShape } from '@/lib/invitations'
import { createClient } from '@/lib/supabase/server'

export async function acceptInvite(_prev: FormState, form: FormData): Promise<FormState> {
  const token = form.get('token')
  if (typeof token !== 'string' || !isInviteTokenShape(token)) {
    return { status: 'error', message: ACCEPT_ERRORS.not_found }
  }

  const supabase = await createClient()
  const { data: preview } = await supabase.rpc('invitation_preview', { p_token: token })
  const { data: organizationId, error } = await supabase.rpc('accept_invitation', { p_token: token })
  if (error || !organizationId) {
    const key = error?.message ?? ''
    return {
      status: 'error',
      message: ACCEPT_ERRORS[key] ?? 'The invitation could not be accepted. Try again in a moment.',
      values: { reason: key in ACCEPT_ERRORS ? key : 'unknown' },
    }
  }

  revalidatePath('/', 'layout')
  // For an invitation to one competition, accept_invitation returns the competition's id.
  if (preview?.[0]?.competition_id) redirect(`/competitions/${organizationId}`)
  redirect(`/organizations/${organizationId}?notice=joined`)
}
