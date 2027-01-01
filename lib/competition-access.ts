import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { requireViewer } from '@/lib/auth/session'
import { competitionAccess } from '@/lib/competition-roles'
import { UUID } from '@/lib/auth/validation'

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
        'id, name, profile, indoor, level, status, starts_at, ends_at, timezone, venue_name, city, region, country_code, about, banner_path, contact_email, contact_phone, published_at, updated_at, registration_open, organization_id, age_counted, age_date, organizations(id, name, verified_at)',
      )
      .eq('id', id)
      .maybeSingle()
      .throwOnError(),
    supabase.from('role_assignments').select('role, organization_id, competition_id, event_ids, event_groups').eq('user_id', user.id).throwOnError(),
  ])
  // Someone with no part in any competition belongs on the welcome page, not inside a meet's console.
  if (!isPlatformAdmin && (roles ?? []).length === 0) redirect('/competitions')
  if (!competition || !competition.organizations) notFound()

  const access = competitionAccess(roles ?? [], { id, organizationId: competition.organization_id, isPlatformAdmin })
  if (access.desk && !access.desk.some((path) => returnPath.startsWith(`/competitions/${id}${path}`))) redirect(`/competitions/${id}/check-in`)
  return { supabase, competition, org: competition.organizations, isPlatformAdmin, ...access }
}
