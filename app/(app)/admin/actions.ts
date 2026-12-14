'use server'

import { revalidatePath } from 'next/cache'
import { requirePlatformAdmin } from '@/lib/auth/session'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function setVerified(form: FormData, verified: boolean) {
  const id = form.get('id')
  if (typeof id !== 'string' || !UUID.test(id)) return
  const { supabase } = await requirePlatformAdmin('/admin')
  // The database also refuses this for anyone but a platform admin (guard_organization_verification).
  await supabase
    .from('organizations')
    .update({ verified_at: verified ? new Date().toISOString() : null })
    .eq('id', id)
  revalidatePath('/', 'layout')
  revalidatePath('/admin')
  revalidatePath(`/organizations/${id}`)
}

export async function verifyOrganization(form: FormData) {
  await setVerified(form, true)
}

export async function unverifyOrganization(form: FormData) {
  await setVerified(form, false)
}
