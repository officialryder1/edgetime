'use client'

import { Check, ChevronsUpDown } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { STATUS_LABEL } from '@/lib/competitions'
import type { ConsoleCompetition } from '@/lib/console'
import { dateSpan } from '@/lib/fixture-dates'
import { cn } from '@/lib/utils'

export const competitionDates = (c: ConsoleCompetition) =>
  `${dateSpan({ startsAt: c.starts_at, endsAt: c.ends_at, timeZone: c.timezone })} ${new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: c.timezone }).format(new Date(c.starts_at))}`

/**
 * The competition being worked on. Picking another one keeps the section, so moving from one meet's results to
 * another's is a single choice.
 */
export function CompetitionSwitcher({
  competitions,
  current,
  section,
  onNavigate,
}: {
  competitions: ConsoleCompetition[]
  current: ConsoleCompetition | null
  section: string
  onNavigate?: () => void
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const q = query.trim().toLowerCase()
  const shown = competitions.filter((c) => !q || `${c.name}\n${c.searchNames}`.toLowerCase().includes(q) || c.organizationName.toLowerCase().includes(q)).slice(0, 40)

  const choose = (c: ConsoleCompetition) => {
    setOpen(false)
    setQuery('')
    onNavigate?.()
    router.push(`/competitions/${c.id}${section}`)
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        disabled={competitions.length === 0}
        className="group flex w-full items-start gap-3 rounded-lg bg-white/[0.06] px-3 py-3 text-left transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint disabled:cursor-default"
      >
        <span className="min-w-0 flex-1">
          {current ? (
            <>
              <span className="block font-display text-[20px] font-bold italic leading-[1.1] text-white">{current.name}</span>
              <span className="mt-1 block text-[13px] text-white/60">
                {competitionDates(current)}, {STATUS_LABEL[current.status].toLowerCase()}
              </span>
            </>
          ) : (
            <span className="block text-[15px] font-semibold text-white/80">
              {competitions.length ? 'Choose a competition' : 'No competitions yet'}
            </span>
          )}
        </span>
        {competitions.length > 0 && <ChevronsUpDown aria-hidden="true" className="mt-1 size-4 shrink-0 text-white/50" />}
        <span className="sr-only">, change competition</span>
      </button>

      {open && (
        <div id={listId} className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-border bg-card text-night shadow-[0_12px_32px_-8px_rgb(12_30_48/0.45)]">
          <label className="block border-b border-border p-2">
            <span className="sr-only">Find a competition</span>
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && shown[0]) choose(shown[0])
              }}
              placeholder="Find a competition"
              className="w-full rounded-md bg-muted px-2.5 py-2 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <ul className="max-h-[50vh] overflow-y-auto py-1">
            {shown.length === 0 && <li className="px-3 py-2 text-[15px] text-muted-foreground">No competition matches.</li>}
            {shown.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => choose(c)}
                  className={cn('flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-ice', c.id === current?.id && 'bg-ice/60')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug">{c.name}</span>
                    <span className="block text-[13px] text-muted-foreground">
                      {competitionDates(c)} · {c.organizationName}
                    </span>
                  </span>
                  {c.id === current?.id && <Check aria-label="Current" className="mt-0.5 size-4 shrink-0 text-sprint-deep" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
