import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { requireViewer } from '@/lib/auth/session'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Loads a competition the viewer may see (RLS decides) and works out what they may do with it.
 * The flags only choose which controls to show; the database enforces the same rules on every write.
 */
export async function loadCompetition(id: string, returnPath: string) {
  if (!UUID.test(id)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(returnPath)

  const [{ data: competition }, { data: roles }] = await Promise.all([
    supabase
      .from('competitions')
      .select(
        'id, name, profile, level, status, starts_at, ends_at, timezone, venue_name, city, region, country_code, about, banner_path, contact_email, contact_phone, published_at, updated_at, organization_id, organizations(id, name, verified_at)',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase.from('role_assignments').select('role, organization_id, competition_id').eq('user_id', user.id),
  ])
  // Someone with no part in any competition belongs on the welcome page, not inside a meet's console.
  if (!isPlatformAdmin && (roles ?? []).length === 0) redirect('/competitions')
  if (!competition || !competition.organizations) notFound()

  const isOrgAdmin = (roles ?? []).some((r) => r.role === 'org_admin' && r.organization_id === competition.organization_id)
  const canDelete = isPlatformAdmin || isOrgAdmin
  const canManage = canDelete || (roles ?? []).some((r) => r.role === 'competition_manager' && r.competition_id === id)

  return { supabase, competition, org: competition.organizations, canManage, canDelete }
}
