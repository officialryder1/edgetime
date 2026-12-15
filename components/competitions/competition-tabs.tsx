import Link from 'next/link'
import { cn } from '@/lib/utils'

const TABS = [
  { key: 'overview', label: 'Overview', path: '' },
  { key: 'events', label: 'Events', path: '/events' },
  { key: 'schedule', label: 'Schedule', path: '/schedule' },
  { key: 'entries', label: 'Entries', path: '/entries', managersOnly: true },
  { key: 'participants', label: 'Participants', path: '/participants', managersOnly: true },
  { key: 'start-lists', label: 'Start lists', path: '/start-lists', managersOnly: true },
  { key: 'results', label: 'Results', path: '/results', managersOnly: true },
  { key: 'timing', label: 'Timing', path: '/timing', managersOnly: true },
] as const

export type CompetitionTab = (typeof TABS)[number]['key']

/** Sections of one competition, marked like the phone header: a sprint-blue bar under the current one. */
export function CompetitionTabs({ id, current, manage }: { id: string; current: CompetitionTab; manage: boolean }) {
  // Entries hold athletes' personal details, so only the people running the competition see those tabs.
  const tabs = TABS.filter((tab) => manage || !('managersOnly' in tab))
  return (
    <nav aria-label="Competition sections" className="mt-6 border-b border-border lg:hidden">
      <ul className="-mb-px flex flex-wrap gap-x-1">
        {tabs.map((tab) => {
          const active = tab.key === current
          return (
            <li key={tab.key}>
              <Link
                href={`/competitions/${id}${tab.path}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center px-2.5 py-2.5 text-[16px] font-semibold transition-colors sm:px-3 sm:py-3',
                  active ? 'text-night' : 'text-muted-foreground hover:text-night',
                )}
              >
                {tab.label}
                <span
                  aria-hidden="true"
                  className={cn('absolute inset-x-2.5 bottom-0 h-[3px] bg-sprint sm:inset-x-3', active ? 'opacity-100' : 'opacity-0')}
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
