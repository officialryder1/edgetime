import type { ConsoleCompetition, ConsoleOrganization } from '@/lib/console'

export type ConsoleData = {
  name: string
  email: string
  competitions: ConsoleCompetition[]
  organizations: ConsoleOrganization[]
  isPlatformAdmin: boolean
  pendingVerifications: number
  /** The competition last opened, so its pages stay one click away on every console page. */
  rememberedId: string | null
}

/** The sections of one competition, in the order a meet is prepared and run. */
export const COMPETITION_SECTIONS = [
  { path: '', label: 'Overview' },
  { path: '/details', label: 'Details' },
  { path: '/events', label: 'Events' },
  { path: '/schedule', label: 'Schedule' },
  { path: '/entries', label: 'Entries' },
  { path: '/participants', label: 'Participants and bibs' },
  { path: '/relays', label: 'Relays' },
  { path: '/check-in', label: 'Check-in' },
  { path: '/start-lists', label: 'Start lists' },
  { path: '/results', label: 'Results' },
  { path: '/records', label: 'Records' },
  { path: '/statistics', label: 'Statistics' },
  { path: '/teams', label: 'Teams' },
  { path: '/news', label: 'News' },
  { path: '/timing', label: 'Timing' },
  { path: '/access', label: 'Access', managersOnly: true },
] as const

/** The sections this person can open in a competition. */
export const sectionsFor = (c: ConsoleCompetition) =>
  COMPETITION_SECTIONS.filter((s) => (c.desk ? (c.desk as string[]).includes(s.path) : c.canManage || !('managersOnly' in s)))

const COMPETITION_PATH = /^\/competitions\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/[a-z-]+)?/i

/** The competition a path belongs to, and which of its sections. */
export function competitionInPath(pathname: string): { id: string; section: string } | null {
  const m = COMPETITION_PATH.exec(pathname)
  if (!m) return null
  const section = COMPETITION_SECTIONS.find((s) => s.path === (m[2] ?? ''))?.path ?? ''
  return { id: m[1]!.toLowerCase(), section }
}
