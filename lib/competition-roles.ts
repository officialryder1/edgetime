import type { AppRole } from '@/lib/orgs'

/** Roles that give a person rights to one competition, highest first (Roster's Admin / Update / Read). */
export const COMPETITION_ROLES = ['competition_manager', 'referee', 'results_official', 'check_in_official', 'competition_viewer'] as const
export type CompetitionRole = (typeof COMPETITION_ROLES)[number]

export const COMPETITION_ROLE_INFO: Record<CompetitionRole, { label: string; does: string }> = {
  competition_manager: { label: 'Manager', does: 'Runs the whole meet, except deleting it' },
  referee: { label: 'Referee', does: 'Enters and approves results' },
  results_official: { label: 'Results official', does: 'Enters results; someone else approves them' },
  check_in_official: { label: 'Check-in official', does: 'Gets one page: ticks who is here, puts an X on who is absent' },
  competition_viewer: { label: 'Viewer', does: 'Sees every page of the meet, changes nothing' },
}

export const isCompetitionRole = (r: string): r is CompetitionRole => (COMPETITION_ROLES as readonly string[]).includes(r)

type RoleRow = { role: AppRole; organization_id: string | null; competition_id: string | null }

/**
 * What a person may do in one competition, from their role rows. Mirrors the database helpers
 * (can_manage_competition, is_competition_staff, mark_check_in, can_enter_results, can_approve_results, can_grant_competition_role);
 * the flags only choose which controls to show, the database refuses everything else.
 */
export function competitionAccess(roles: RoleRow[], c: { id: string; organizationId: string; isPlatformAdmin: boolean }) {
  const has = (role: AppRole) => roles.some((r) => r.role === role && r.competition_id === c.id)
  const isOrgAdmin = roles.some((r) => r.role === 'org_admin' && r.organization_id === c.organizationId)
  const canDelete = c.isPlatformAdmin || isOrgAdmin
  const canManage = canDelete || has('competition_manager')
  const canApprove = canManage || has('referee')
  const canEnterResults = canApprove || has('results_official')
  const canCheckIn = canEnterResults || has('check_in_official')
  const isStaff = canCheckIn || has('competition_viewer')
  /** Here only to check athletes in: their console is the Check-in page and nothing else. */
  const checkInOnly = isStaff && !canEnterResults && !has('competition_viewer')
  /** Competition roles this person may hand out (and take away) here. */
  const grantable: CompetitionRole[] = canDelete ? [...COMPETITION_ROLES] : canManage ? COMPETITION_ROLES.filter((r) => r !== 'competition_manager') : []
  return { canDelete, canManage, canApprove, canEnterResults, canCheckIn, checkInOnly, isStaff, grantable }
}
