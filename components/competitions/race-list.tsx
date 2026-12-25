'use client'

// The list beside the Results and Start lists tables: Men, Women, Mixed, then each event with its heats. A tick means finished. On phones it
// opens from a button, so the results come first.
import { Check, ChevronDown, Search } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { findAthletes } from '@/app/(app)/competitions/result-actions'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { SEX_LABEL, type EventSex } from '@/lib/events'
import { cn } from '@/lib/utils'

export type RaceItem = { key: string; href: string; label: string; heatId: string | null; time: string; done: boolean; empty: boolean }
export type RaceEvent = { id: string; sex: EventSex; name: string; rounds: { id: string; day: string; items: RaceItem[] }[] }

export function RaceList({ competitionId, events, days, current, currentLabel }: { competitionId: string; events: RaceEvent[]; days: { value: string; label: string }[]; current: string; currentLabel: string }) {
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState('')
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; heats: Record<string, string[]> } | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const search = query.trim()

  useEffect(() => {
    if (search.length < 2 && !/^\d+$/.test(search)) return
    let stale = false
    const timer = setTimeout(async () => {
      const heats = await findAthletes(competitionId, search).catch(() => ({}))
      if (!stale) setFound({ query: search, heats })
    }, 300)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [competitionId, search])

  // Bring the open race into view inside the list, without moving the page.
  useEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-current]')
    if (box && row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2)
  }, [current, open])

  const searching = search.length >= 2 || /^\d+$/.test(search)
  const names = searching && found?.query === search ? found.heats : null
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = events.flatMap((e) => {
    const text = ` ${SEX_LABEL[e.sex]} ${e.name}`.toLowerCase()
    const eventFits = words.every((w) => text.includes(` ${w}`))
    const rounds = e.rounds
      .filter((r) => !day || r.day === day)
      .map((r) => ({ ...r, items: !searching || eventFits ? r.items : r.items.filter((i) => i.heatId && names?.[i.heatId]) }))
      .filter((r) => r.items.length > 0)
    return rounds.length ? [{ ...e, rounds }] : []
  })

  return (
    <aside aria-label="Races and events" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="race-list"
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-md border border-input bg-line px-3.5 text-left text-[16px] font-semibold text-night focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 lg:hidden"
      >
        <span className="min-w-0 py-2">
          <span className="block text-[13px] font-medium text-muted-foreground">Change race</span>
          <GenderText>{currentLabel}</GenderText>
        </span>
        <ChevronDown aria-hidden className={cn('size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
      </button>

      <div id="race-list" className={cn('mt-3 gap-3 lg:mt-0 lg:grid', open ? 'grid' : 'hidden')}>
        <label className="relative block">
          <span className="sr-only">Find an athlete, bib or event</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Athlete, bib or event" className="pl-9" />
        </label>
        {days.length > 1 && (
          <Select aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">All days</option>
            {days.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </Select>
        )}
        <div ref={list} className="relative max-h-[60dvh] overflow-y-auto pr-1 [scrollbar-width:thin] lg:max-h-[calc(100dvh-10rem)]">
          {shown.length === 0 && (
            <p role="status" className="py-2 text-[15px] text-muted-foreground">
              {searching && !names ? 'Looking…' : 'Nobody and nothing by that name is on a start list here.'}
            </p>
          )}
          {(['men', 'women', 'mixed'] as const).map((sex) => {
            const mine = shown.filter((e) => e.sex === sex)
            if (mine.length === 0) return null
            return (
              <section key={sex} aria-label={SEX_LABEL[sex]} className="mb-5">
                <h2 className="mb-2 text-[18px] font-bold italic">
                  <GenderText>{SEX_LABEL[sex]}</GenderText>
                </h2>
                {mine.map((e) => (
                  <div key={e.id} className="mb-3">
                    <h3 className="text-[15px] font-semibold leading-snug text-night">{e.name}</h3>
                    <ul className="mt-1 border-l border-border">
                      {e.rounds
                        .flatMap((r) => r.items)
                        .map((i) => {
                          const active = i.key === current
                          return (
                            <li key={i.key}>
                              <Link
                                href={i.href}
                                prefetch={false}
                                aria-current={active ? 'page' : undefined}
                                onClick={() => setOpen(false)}
                                className={cn(
                                  '-ml-px flex min-h-11 items-center gap-2 border-l-[3px] py-1 pl-3 pr-2 text-[15px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40 lg:min-h-9',
                                  active ? 'border-sprint-deep bg-ice font-semibold text-night' : 'border-transparent text-night/80 hover:bg-ice/60',
                                  i.empty && !active && 'text-muted-foreground',
                                )}
                              >
                                <span className="min-w-0 flex-1">
                                  {i.label}
                                  {i.heatId && names?.[i.heatId] && <span className="block text-[14px] font-medium text-sprint-deep">{names[i.heatId]!.join(', ')}</span>}
                                </span>
                                <span className="font-display text-[14px] tabular-nums text-muted-foreground">{i.time}</span>
                                {i.done ? <Check aria-label="Finished" className="size-4 shrink-0 text-sprint-deep" /> : <span className="w-4 shrink-0" />}
                              </Link>
                            </li>
                          )
                        })}
                    </ul>
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
