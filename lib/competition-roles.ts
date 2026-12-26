import type { AppRole } from '@/lib/orgs'

/** Roles that give a person rights to one competition, highest first (Roster's Admin / Update / Read). */
export const COMPETITION_ROLES = ['competition_manager', 'referee', 'results_official', 'check_in_official', 'competition_viewer'] as const
export type CompetitionRole = (typeof COMPETITION_ROLES)[number]

export const COMPETITION_ROLE_INFO: Record<CompetitionRole, { label: string; does: string }> = {
  competition_manager: { label: 'Manager', does: 'Runs the whole meet, except deleting it' },
  referee: { label: 'Head official', does: 'Checks athletes in, enters results, and gives the final approval that makes them count. For every event or the ones you pick' },
  results_official: { label: 'Event official', does: 'Checks athletes in, enters results and gives the first approval; they stay pending until a head official approves them too. For every event or the ones you pick' },
  check_in_official: { label: 'Call room official', does: 'Gets one page: ticks who is here, puts an X on who is absent, then saves each event' },
  competition_viewer: { label: 'Viewer', does: 'Sees every page of the meet, changes nothing' },
}

export type DeskPath = '/check-in' | '/results'

export const isCompetitionRole = (r: string): r is CompetitionRole => (COMPETITION_ROLES as readonly string[]).includes(r)

/** Roles that can be for some events only. */
export const takesEvents = (r: string) => r === 'referee' || r === 'results_official'

/** `event_ids`: the only events the role is for; null for all of them. */
type RoleRow = { role: AppRole; organization_id: string | null; competition_id: string | null; event_ids?: string[] | null }

/**
 * What a person may do in one competition, from their role rows. Mirrors the database helpers
 * (can_manage_competition, is_competition_staff, mark_check_in, can_enter_results, can_approve_results, can_grant_competition_role);
 * the flags say what they may do in at least one event, `forEvent` what they may do in that one. They only choose which controls to show, the database refuses everything else.
 */
export function competitionAccess(roles: RoleRow[], c: { id: string; organizationId: string; isPlatformAdmin: boolean }) {
  const has = (role: AppRole) => roles.some((r) => r.role === role && r.competition_id === c.id)
  const isOrgAdmin = roles.some((r) => r.role === 'org_admin' && r.organization_id === c.organizationId)
  const canDelete = c.isPlatformAdmin || isOrgAdmin
  const canManage = canDelete || has('competition_manager')
  const abilities = (holds: (role: AppRole) => boolean) => {
    const canApprove = canManage || holds('referee')
    const canEnterResults = canApprove || holds('results_official')
    return { canApprove, canEnterResults, canCheckIn: canEnterResults || holds('check_in_official') }
  }
  const { canApprove, canEnterResults, canCheckIn } = abilities(has)
  const forEvent = (eventId: string) =>
    abilities((role) => roles.some((r) => r.role === role && r.competition_id === c.id && (!r.event_ids || r.event_ids.includes(eventId))))
  const isStaff = canCheckIn || has('competition_viewer')
  /** Here for the call room, or for some events only: these pages are their whole console. Null for everyone else. */
  const wholeMeet = canManage || roles.some((r) => r.competition_id === c.id && (r.role === 'competition_viewer' || (takesEvents(r.role) && !r.event_ids)))
  const desk: DeskPath[] | null = !isStaff || wholeMeet ? null : canEnterResults ? ['/check-in', '/results'] : ['/check-in']
  /** Competition roles this person may hand out (and take away) here. */
  const grantable: CompetitionRole[] = canDelete ? [...COMPETITION_ROLES] : canManage ? COMPETITION_ROLES.filter((r) => r !== 'competition_manager') : []
  return { canDelete, canManage, canApprove, canEnterResults, canCheckIn, forEvent, desk, isStaff, grantable }
}
