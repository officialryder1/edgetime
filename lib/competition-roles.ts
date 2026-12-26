import type { EventCategory } from '@/lib/events'
import type { AppRole } from '@/lib/orgs'

/** Roles that give a person rights to one competition, highest first (Roster's Admin / Update / Read). */
export const COMPETITION_ROLES = ['competition_manager', 'referee', 'results_official', 'check_in_official', 'competition_viewer'] as const
export type CompetitionRole = (typeof COMPETITION_ROLES)[number]

export const COMPETITION_ROLE_INFO: Record<CompetitionRole, { label: string; does: string }> = {
  competition_manager: { label: 'Manager', does: 'Runs the whole meet, except deleting it' },
  referee: { label: 'Head official', does: 'Checks athletes in, enters results, and gives the final approval that makes them count. For every event or the ones you pick' },
  results_official: { label: 'Event official', does: 'Checks athletes in, enters results and gives the first approval; they stay pending until a head official approves them too' },
  check_in_official: { label: 'Call room official', does: 'Gets one page: ticks who is here, puts an X on who is absent, corrects mistakes, then saves each event. For every event or the ones you pick' },
  competition_viewer: { label: 'Viewer', does: 'Sees every page of the meet, changes nothing' },
}

export type DeskPath = '/check-in' | '/results'

export const isCompetitionRole = (r: string): r is CompetitionRole => (COMPETITION_ROLES as readonly string[]).includes(r)

/** The kinds of event official. Everything that is not a jump or a throw is track, combined events too. */
export const EVENT_KINDS = [
  { value: 'track', label: 'Track', covers: 'Sprints, distance, hurdles, relays, walks, road and combined events' },
  { value: 'jump', label: 'Jump', covers: 'High jump, long jump, triple jump and pole vault' },
  { value: 'throw', label: 'Throw', covers: 'Shot put, discus, javelin and hammer' },
] as const
export type EventKind = (typeof EVENT_KINDS)[number]['value']

/** Mirrors private.has_event_role in the database. */
export const eventKind = (category: EventCategory): EventKind => (category === 'jump' || category === 'throw' ? category : 'track')

/** "Track official", "Jump and throw official"; "Event official" for every event. */
export function officialLabel(kinds: readonly string[]): string {
  const words = EVENT_KINDS.filter((k) => kinds.includes(k.value)).map((k) => k.value)
  if (words.length === 0) return 'Event official'
  const text = `${[words.slice(0, -1).join(', '), words.at(-1)].filter(Boolean).join(' and ')} official`
  return text[0]!.toUpperCase() + text.slice(1)
}

/** Roles that can be for some events only. */
export const takesEvents = (r: string) => r === 'referee' || r === 'results_official' || r === 'check_in_official'

/** `event_ids` and `event_groups`: the only events, and kinds of event, the role is for; both null for all of them. */
type RoleRow = { role: AppRole; organization_id: string | null; competition_id: string | null; event_ids?: string[] | null; event_groups?: string[] | null }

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
  const forEvent = (event: { id: string; category: EventCategory }) =>
    abilities((role) =>
      roles.some(
        (r) =>
          r.role === role &&
          r.competition_id === c.id &&
          ((!r.event_ids && !r.event_groups) || r.event_ids?.includes(event.id) || r.event_groups?.includes(eventKind(event.category))),
      ),
    )
  const isStaff = canCheckIn || has('competition_viewer')
  /** Officials: these pages are their whole console, whether for some events or all. Null for managers, viewers and everyone else. */
  const desk: DeskPath[] | null = !isStaff || canManage || has('competition_viewer') ? null : canEnterResults ? ['/check-in', '/results'] : ['/check-in']
  /** Competition roles this person may hand out (and take away) here. */
  const grantable: CompetitionRole[] = canDelete ? [...COMPETITION_ROLES] : canManage ? COMPETITION_ROLES.filter((r) => r !== 'competition_manager') : []
  return { canDelete, canManage, canApprove, canEnterResults, canCheckIn, forEvent, desk, isStaff, grantable }
}
