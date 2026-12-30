import 'server-only'
import { notFound } from 'next/navigation'
import { requireViewer } from '@/lib/auth/session'
import { UUID } from '@/lib/auth/validation'

/**
 * Loads an organization for its athlete registry. Only the people who run its competitions may use it
 * (platform admins and its org admins): the same rule as
 * private.can_manage_org_athletes, which RLS enforces on every read. Only platform admins change
 * or delete an athlete. Anyone else gets a 404,
 * so the page does not reveal that the registry exists.
 */
export async function loadRegistry(orgId: string, returnPath: string) {
  if (!UUID.test(orgId)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(returnPath)

  const [{ data: org }, { data: roles }] = await Promise.all([
    supabase.from('organizations').select('id, name, country_code').eq('id', orgId).maybeSingle().throwOnError(),
    supabase.from('role_assignments').select('role, organization_id').eq('user_id', user.id).throwOnError(),
  ])
  if (!org) notFound()

  const allowed = isPlatformAdmin || (roles ?? []).some((r) => r.role === 'org_admin' && r.organization_id === orgId)
  if (!allowed) notFound()

  return { supabase, org, isPlatformAdmin }
}
