'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

const TABS = [
  { label: 'Results', path: '' },
  { label: 'Standings', path: '/standings', scoring: true },
  { label: 'Schedule', path: '/schedule' },
  { label: 'Events', path: '/events' },
  { label: 'Participants', path: '/participants' },
  { label: 'News', path: '/news', news: true },
  { label: 'Sponsor', path: '/sponsor', sponsor: true },
  { label: 'About', path: '/about' },
] as const

/** A competition's public sections, marked like the console's tabs: a sprint-blue bar under the current one. Scrolls sideways on phones. */
export function PublicTabs({ id, scoring, news, sponsor }: { id: string; scoring: boolean; news: boolean; sponsor: boolean }) {
  const pathname = usePathname()
  const base = `/results/${id}`
  const row = useRef<HTMLUListElement>(null)
  useEffect(() => {
    row.current?.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [pathname])
  return (
    <nav aria-label="Competition sections" className="mt-6 border-b border-border">
      <ul ref={row} className="-mb-px flex gap-x-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.filter((tab) => (scoring || !('scoring' in tab)) && (news || !('news' in tab)) && (sponsor || !('sponsor' in tab))).map((tab) => {
          const href = base + tab.path
          const active = pathname === href
          return (
            <li key={tab.label}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-11 items-center whitespace-nowrap px-3 py-2.5 text-[16px] font-semibold transition-colors sm:px-4',
                  active ? 'text-night' : 'text-muted-foreground hover:text-night',
                )}
              >
                {tab.label}
                <span aria-hidden="true" className={cn('absolute inset-x-3 bottom-0 h-[3px] bg-sprint sm:inset-x-4', active ? 'opacity-100' : 'opacity-0')} />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
