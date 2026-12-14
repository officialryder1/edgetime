import Link from 'next/link'
import { cn } from '@/lib/utils'

const TABS = [
  { key: 'overview', label: 'Overview', path: '' },
  { key: 'events', label: 'Events', path: '/events' },
  { key: 'schedule', label: 'Schedule', path: '/schedule' },
] as const

export type CompetitionTab = (typeof TABS)[number]['key']

/** Sections of one competition, marked like the phone header: a sprint-blue bar under the current one. */
export function CompetitionTabs({ id, current }: { id: string; current: CompetitionTab }) {
  return (
    <nav aria-label="Competition sections" className="mt-6 border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {TABS.map((tab) => {
          const active = tab.key === current
          return (
            <li key={tab.key}>
              <Link
                href={`/competitions/${id}${tab.path}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center px-3 py-3 text-[16px] font-semibold transition-colors',
                  active ? 'text-night' : 'text-muted-foreground hover:text-night',
                )}
              >
                {tab.label}
                <span
                  aria-hidden="true"
                  className={cn('absolute inset-x-3 bottom-0 h-[3px] bg-sprint', active ? 'opacity-100' : 'opacity-0')}
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
