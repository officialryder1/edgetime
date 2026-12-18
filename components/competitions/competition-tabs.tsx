'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

const TABS = [
  { key: 'overview', label: 'Overview', path: '' },
  { key: 'events', label: 'Events', path: '/events' },
  { key: 'schedule', label: 'Schedule', path: '/schedule' },
  { key: 'entries', label: 'Entries', path: '/entries', staffOnly: true },
  { key: 'participants', label: 'Participants', path: '/participants', staffOnly: true },
  { key: 'check-in', label: 'Check-in', path: '/check-in', staffOnly: true },
  { key: 'start-lists', label: 'Start lists', path: '/start-lists', staffOnly: true },
  { key: 'results', label: 'Results', path: '/results', staffOnly: true },
  { key: 'records', label: 'Records', path: '/records', staffOnly: true },
  { key: 'scoring', label: 'Scoring', path: '/scoring', staffOnly: true },
  { key: 'timing', label: 'Timing', path: '/timing', staffOnly: true },
  { key: 'access', label: 'Access', path: '/access', managersOnly: true },
] as const

export type CompetitionTab = (typeof TABS)[number]['key']

/**
 * Sections of one competition, marked like the phone header: a sprint-blue bar under the current one. One row that
 * scrolls sideways on phones, brought to the current tab when the page opens.
 */
export function CompetitionTabs({ id, current, staff, manage }: { id: string; current: CompetitionTab; staff: boolean; manage: boolean }) {
  // Entries hold athletes' personal details, so only the meet's staff (managers, officials, viewers) see those tabs.
  const row = useRef<HTMLUListElement>(null)
  useEffect(() => {
    row.current?.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [current])
  const tabs = TABS.filter((tab) => ('managersOnly' in tab ? manage : 'staffOnly' in tab ? staff : true))
  return (
    <nav aria-label="Competition sections" className="mt-6 border-b border-border lg:hidden print:hidden">
      <ul ref={row} className="-mb-px flex gap-x-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab) => {
          const active = tab.key === current
          return (
            <li key={tab.key}>
              <Link
                href={`/competitions/${id}${tab.path}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center whitespace-nowrap px-2.5 py-2.5 text-[16px] font-semibold transition-colors sm:px-3 sm:py-3',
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
