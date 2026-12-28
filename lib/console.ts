import 'server-only'
import { cache } from 'react'
import { getViewer } from '@/lib/auth/session'
import { competitionAccess, type DeskPath } from '@/lib/competition-roles'
import type { CompetitionStatus } from '@/lib/competitions'

export type ConsoleCompetition = {
  id: string
  name: string
  /** Other names people type for it, one per line; searched, never shown. */
  searchNames: string
  status: CompetitionStatus
  starts_at: string
  ends_at: string
  timezone: string
  venue_name: string | null
  city: string | null
  country_code: string
  banner_path: string | null
  organizationId: string
  organizationName: string
  /** Runs this meet (manager, org admin or EdgeTime staff); otherwise an official or viewer. */
  canManage: boolean
  /** A call room, event or head official: the only pages that open. */
  desk: DeskPath[] | null
}

/** `clubWaiting`: athletes waiting for this club's answer; null when the organization is not a club on EdgeTime. */
export type ConsoleOrganization = { id: string; name: string; isAdmin: boolean; clubWaiting: number | null }

const LIMIT = 500

/**
 * What the console is about for this person: the competitions they run (every one for EdgeTime staff) and the
 * organizations they belong to. `deskOnly`: such an official and nothing else, anywhere. Cached per request, so the layout and the page share it.
 */
export const loadConsole = cache(async () => {
  const { supabase, user, isPlatformAdmin } = await getViewer()
  if (!user) return { competitions: [] as ConsoleCompetition[], organizations: [] as ConsoleOrganization[], isPlatformAdmin, isOrganizer: false, deskOnly: false }

  const [{ data: roles }, { data: clubs }] = await Promise.all([
    supabase.from('role_assignments').select('role, organization_id, competition_id, event_ids, event_groups, organizations(id, name)').eq('user_id', user.id).throwOnError(),
    supabase.rpc('my_club_accounts'),
  ])
  const clubWaiting = new Map((clubs ?? []).map((c) => [c.organization_id, c.waiting]))

  // A database that does not answer throws above, so it never reads as having no role.
  // The console is for people with a part in running competitions: any role, or EdgeTime staff. Everyone else
  // (athletes, coaches, people who have just signed up) gets the welcome page instead.
  const isOrganizer = isPlatformAdmin || (roles ?? []).length > 0

  const orgs = new Map<string, ConsoleOrganization>()
  for (const r of roles ?? []) {
    if (!r.organizations) continue
    const known = orgs.get(r.organizations.id)
    orgs.set(r.organizations.id, { id: r.organizations.id, name: r.organizations.name, isAdmin: Boolean(known?.isAdmin) || r.role === 'org_admin', clubWaiting: clubWaiting.get(r.organizations.id) ?? null })
  }
  const adminOrgs = (roles ?? []).filter((r) => r.role === 'org_admin' && r.organization_id).map((r) => r.organization_id!)
  // Every competition the person has a role in: managers, officials and viewers.
  const managed = [...new Set((roles ?? []).filter((r) => r.competition_id).map((r) => r.competition_id!))]

  const select = 'id, name, search_names, status, starts_at, ends_at, timezone, venue_name, city, country_code, banner_path, organization_id, organizations(name)'
  let query = supabase.from('competitions').select(select).order('starts_at', { ascending: false }).limit(LIMIT)
  if (!isPlatformAdmin) {
    const parts = [
      adminOrgs.length ? `organization_id.in.(${adminOrgs.join(',')})` : null,
      managed.length ? `id.in.(${managed.join(',')})` : null,
    ].filter(Boolean)
    if (parts.length === 0) return { competitions: [], organizations: sortByName([...orgs.values()]), isPlatformAdmin, isOrganizer, deskOnly: false }
    query = query.or(parts.join(','))
  }
  const { data } = await query.throwOnError()

  const competitions: ConsoleCompetition[] = (data ?? []).map((c) => {
    const { canManage, desk } = competitionAccess(roles ?? [], { id: c.id, organizationId: c.organization_id, isPlatformAdmin })
    return {
      id: c.id,
      name: c.name,
      searchNames: c.search_names ?? '',
      status: c.status,
      starts_at: c.starts_at,
      ends_at: c.ends_at,
      timezone: c.timezone,
      venue_name: c.venue_name,
      city: c.city,
      country_code: c.country_code,
      banner_path: c.banner_path,
      organizationId: c.organization_id,
      organizationName: c.organizations?.name ?? '',
      canManage,
      desk,
    }
  })
  const deskOnly = orgs.size === 0 && competitions.length > 0 && competitions.every((c) => c.desk)
  return { competitions, organizations: sortByName([...orgs.values()]), isPlatformAdmin, isOrganizer, deskOnly }
})

const sortByName = <T extends { name: string }>(list: T[]) => list.sort((a, b) => a.name.localeCompare(b.name))
