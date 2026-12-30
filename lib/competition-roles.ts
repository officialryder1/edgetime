import type { EventCategory } from '@/lib/events'
import type { AppRole } from '@/lib/orgs'

/** Roles that give a person rights to one competition, highest first (Roster's Admin / Update / Read). */
export const COMPETITION_ROLES = ['competition_manager', 'referee', 'results_official', 'check_in_official', 'competition_viewer'] as const
export type CompetitionRole = (typeof COMPETITION_ROLES)[number]

export const COMPETITION_ROLE_INFO: Record<CompetitionRole, { label: string; does: string }> = {
  competition_manager: { label: 'Meet manager', does: 'Sees every page of the meet, changes nothing' },
  referee: { label: 'Referee', does: 'Track or field. Checks athletes in, enters results and gives the final approval. With electronic timing they only see the results of races' },
  results_official: { label: 'Chief judge', does: 'Track, jump or throw. Checks athletes in, enters results and gives the first approval. With electronic timing they only see the results of races' },
  check_in_official: { label: 'Call room referee', does: 'Gets one page: ticks who is here, puts an X on who is absent, corrects mistakes, then saves each event. For every event or the ones you pick' },
  competition_viewer: { label: 'Viewer', does: 'Sees every page of the meet, changes nothing' },
}

export type DeskPath = '/check-in' | '/results'

export const isCompetitionRole = (r: string): r is CompetitionRole => (COMPETITION_ROLES as readonly string[]).includes(r)

/** The kinds of event. Everything that is not a jump or a throw is track, combined events too. */
export const EVENT_KINDS = [
  { value: 'track', label: 'Track', kinds: ['track'] },
  { value: 'jump', label: 'Jump', kinds: ['jump'] },
  { value: 'throw', label: 'Throw', kinds: ['throw'] },
] as const
export type EventKind = (typeof EVENT_KINDS)[number]['value']

/** What an official can be chosen for: one or more kinds of event under one name. */
export type Category = { value: string; label: string; kinds: readonly EventKind[] }

/** The categories of a role: a referee is for track or field, a chief judge for track, jump or throw. Null for a role without them. */
export const categoriesOf = (role: string): readonly Category[] | null =>
  role === 'results_official' ? EVENT_KINDS : role === 'referee' ? [EVENT_KINDS[0], { value: 'field', label: 'Field', kinds: ['jump', 'throw'] }] : null

/** Mirrors private.has_event_role in the database. */
export const eventKind = (category: EventCategory): EventKind => (category === 'jump' || category === 'throw' ? category : 'track')

/** "Field referee", "Jump and throw chief judge", from the kinds of their events; only "Referee" or "Chief judge" for every event. */
export function officialLabel(role: CompetitionRole, kinds: readonly string[]): string {
  const { label } = COMPETITION_ROLE_INFO[role]
  const words = (categoriesOf(role) ?? []).filter((c) => c.kinds.some((k) => kinds.includes(k))).map((c) => c.value)
  if (words.length === 0) return label
  const text = `${[words.slice(0, -1).join(', '), words.at(-1)].filter(Boolean).join(' and ')} ${label.toLowerCase()}`
  return text[0]!.toUpperCase() + text.slice(1)
}

/** Roles that can be for some events only. */
export const takesEvents = (r: string) => r === 'referee' || r === 'results_official' || r === 'check_in_official'

/** `event_ids` and `event_groups`: the only events, and kinds of event, the role is for; both null for all of them. */
type RoleRow = { role: AppRole; organization_id: string | null; competition_id: string | null; event_ids?: string[] | null; event_groups?: string[] | null }

/**
 * What a person may do in one competition, from their role rows. Mirrors the database helpers
 * (can_manage_competition, is_competition_staff, mark_check_in, can_enter_results, can_approve_results, can_grant_competition_role);
 * the flags say what they may do in at least one event, `forEvent` what they may do in that one, where `electronic` is a race the
 * camera times: officials only see its results. They only choose which controls to show, the database refuses everything else.
 */
export function competitionAccess(roles: RoleRow[], c: { id: string; organizationId: string; isPlatformAdmin: boolean }) {
  const has = (role: AppRole) => roles.some((r) => r.role === role && r.competition_id === c.id)
  const isOrgAdmin = roles.some((r) => r.role === 'org_admin' && r.organization_id === c.organizationId)
  const canDelete = c.isPlatformAdmin || isOrgAdmin
  const canManage = canDelete
  const abilities = (holds: (role: AppRole) => boolean, electronic = false) => {
    const canApprove = canManage || (holds('referee') && !electronic)
    const canEnterResults = canApprove || (holds('results_official') && !electronic)
    return { canApprove, canEnterResults, canCheckIn: canManage || holds('referee') || holds('results_official') || holds('check_in_official') }
  }
  const { canApprove, canEnterResults, canCheckIn } = abilities(has)
  const forEvent = (event: { id: string; category: EventCategory }, electronic = false) =>
    abilities(
      (role) =>
        roles.some(
          (r) =>
            r.role === role &&
            r.competition_id === c.id &&
            ((!r.event_ids && !r.event_groups) || r.event_ids?.includes(event.id) || r.event_groups?.includes(eventKind(event.category))),
        ),
      electronic,
    )
  const onlyLooks = has('competition_viewer') || has('competition_manager')
  const isStaff = canCheckIn || onlyLooks
  /** Officials: these pages are their whole console, whether for some events or all. Null for organizers, meet managers, viewers and everyone else. */
  const desk: DeskPath[] | null = !isStaff || canManage || onlyLooks ? null : canEnterResults ? ['/check-in', '/results'] : ['/check-in']
  /** Competition roles this person may hand out (and take away) here. */
  const grantable: CompetitionRole[] = canManage ? [...COMPETITION_ROLES] : []
  return { canDelete, canManage, canApprove, canEnterResults, canCheckIn, forEvent, desk, isStaff, grantable }
}
