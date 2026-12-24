'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export type IndexItem = { id: string; label: string; empty?: boolean }

/** The section being read: the last one whose title has passed the top of the screen. */
function useCurrentSection(items: IndexItem[]) {
  const [current, setCurrent] = useState(items[0]!.id)
  const ids = items.map((i) => i.id).join(' ')
  useEffect(() => {
    let frame = 0
    const look = () => {
      frame = 0
      const all = ids.split(' ')
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const passed = all.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 170)
      setCurrent(atEnd ? all.at(-1)! : (passed.at(-1) ?? all[0]!))
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(look)
    }
    look()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [ids])
  return current
}

/**
 * The page's sections, always in reach: a list down the side on wide screens, a strip that stays on top on phones
 * and tablets. The one being read is marked like an assigned lane, and sections with nothing in them say so.
 */
export function DetailsIndex({ items, layout }: { items: IndexItem[]; layout: 'side' | 'strip' }) {
  const current = useCurrentSection(items)
  const strip = useRef<HTMLUListElement>(null)
  useEffect(() => {
    // Only the strip itself scrolls sideways: scrollIntoView would also move the page.
    const list = strip.current
    const link = list?.querySelector<HTMLElement>('[aria-current]')
    if (layout === 'strip' && list && link) list.scrollTo({ left: link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2 })
  }, [current, layout])

  if (layout === 'strip')
    return (
      <nav aria-label="Details sections" className="sticky top-[68px] z-10 -mx-5 mt-6 border-b border-border bg-background px-5 sm:-mx-8 sm:px-8 lg:top-0 xl:hidden">
        <ul ref={strip} className="relative flex gap-2 overflow-x-auto py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((i) => (
            <li key={i.id} className="shrink-0">
              <a
                href={`#${i.id}`}
                aria-current={i.id === current ? 'location' : undefined}
                className={cn(
                  'flex h-11 items-center whitespace-nowrap rounded-md border px-3.5 text-[15px] font-semibold transition-colors',
                  i.id === current ? 'border-sprint-deep bg-sprint-deep text-white' : 'border-border bg-line text-night hover:border-sprint-deep',
                )}
              >
                {i.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    )

  return (
    <nav aria-label="Details sections">
      <ul className="border-l border-border">
        {items.map((i) => {
          const active = i.id === current
          return (
            <li key={i.id}>
              <a
                href={`#${i.id}`}
                aria-current={active ? 'location' : undefined}
                className={cn(
                  'relative flex min-h-10 items-center justify-between gap-3 rounded-r-md py-1.5 pl-4 pr-2 text-[15px] transition-colors',
                  active ? 'bg-ice font-semibold text-night' : 'font-medium text-muted-foreground hover:bg-ice/60 hover:text-night',
                )}
              >
                {active && <span aria-hidden="true" className="absolute inset-y-0 -left-px w-[3px] bg-sprint-deep" />}
                {i.label}
                {i.empty && <span className="text-[13px] font-normal text-muted-foreground">Empty</span>}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
