'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { SECTIONS, type SectionId } from './sections'

/** A list at the side on a computer; on a phone, tabs that scroll sideways like a competition's public ones. */
export function SettingsNav({ base, current }: { base: string; current: SectionId }) {
  const row = useRef<HTMLUListElement>(null)
  useEffect(() => {
    row.current?.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [current])
  return (
    <nav aria-label="Settings" className="border-b border-border lg:border-b-0">
      <ul ref={row} className="-mb-px flex gap-x-1 overflow-x-auto [scrollbar-width:none] lg:mb-0 lg:grid lg:gap-1 [&::-webkit-scrollbar]:hidden">
        {SECTIONS.map((s) => {
          const active = s.id === current
          return (
            <li key={s.id}>
              <Link
                href={s.id === 'profile' ? base : `${base}?section=${s.id}`}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-11 items-center whitespace-nowrap px-3 text-[16px] font-semibold transition-colors lg:rounded-md lg:px-4 lg:hover:bg-ice',
                  active ? 'text-night lg:bg-ice' : 'text-muted-foreground hover:text-night',
                )}
              >
                {s.label}
                <span
                  aria-hidden="true"
                  className={cn('absolute inset-x-3 bottom-0 h-[3px] bg-sprint lg:inset-x-auto lg:inset-y-2 lg:left-0 lg:h-auto lg:w-[3px]', active ? 'opacity-100' : 'opacity-0')}
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
