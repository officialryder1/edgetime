'use client'

import { Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { competitionDates } from '@/components/console/competition-switcher'
import { sectionsFor, type ConsoleData } from '@/components/console/console-data'
import { cn } from '@/lib/utils'

type Hit = { key: string; label: string; detail: string; href: string; also?: string }

/** Ctrl K: jump to any competition, any section of the current one, or any console page by typing. */
export function CommandPalette({ data, currentId, open, onClose }: { data: ConsoleData; currentId: string | null; open: boolean; onClose: () => void }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      input.current?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])

  const current = data.competitions.find((c) => c.id === currentId)
  const pages: Hit[] = [
    ...(current
      ? sectionsFor(current).map((s) => ({ key: `s${s.path}`, label: s.label, detail: current.name, href: `/competitions/${current.id}${s.path}` }))
      : []),
    { key: 'browse', label: 'Browse competitions', detail: 'Competitions', href: '/competitions' },
    { key: 'create', label: 'Create a competition', detail: 'Competitions', href: '/competitions/new' },
    ...data.organizations.map((o) => ({ key: `o${o.id}`, label: o.name, detail: 'Organization', href: `/organizations/${o.id}` })),
    ...data.organizations.filter((o) => o.isAdmin || data.isPlatformAdmin).map((o) => ({ key: `a${o.id}`, label: 'Athletes and clubs', detail: o.name, href: `/organizations/${o.id}/athletes` })),
    ...data.organizations.filter((o) => o.clubWaiting !== null).map((o) => ({ key: `m${o.id}`, label: 'Club members', detail: o.name, href: `/organizations/${o.id}/members` })),
    { key: 'help', label: 'Help', detail: 'Beginner guide', href: '/help' },
    { key: 'account', label: 'Profile and settings', detail: 'Account', href: '/account' },
    { key: 'password', label: 'Change password', detail: 'Account', href: '/account?section=password' },
    ...(data.isPlatformAdmin
      ? [
          { key: 'verify', label: 'Create or verify organizations', detail: 'Administration', href: '/admin' },
          { key: 'roles', label: 'Roles', detail: 'Administration', href: '/admin/roles' },
          { key: 'correct', label: 'Correct athlete details', detail: 'Administration', href: '/admin/athletes' },
          { key: 'audit', label: 'Audit log', detail: 'Administration', href: '/admin/audit' },
        ]
      : []),
  ]
  const comps: Hit[] = data.competitions.map((c) => ({
    key: c.id,
    label: c.name,
    detail: `${competitionDates(c)} · ${c.organizationName}`,
    href: `/competitions/${c.id}`,
    also: c.searchNames,
  }))
  const q = query.trim().toLowerCase()
  const match = (h: Hit) => !q || h.label.toLowerCase().includes(q) || h.detail.toLowerCase().includes(q) || (h.also ?? '').toLowerCase().includes(q)
  const hits = [...comps.filter(match).slice(0, q ? 8 : 5), ...pages.filter(match).slice(0, 10)]
  const pick = Math.min(active, Math.max(hits.length - 1, 0))

  const go = (h: Hit | undefined) => {
    if (!h) return
    onClose()
    setQuery('')
    setActive(0)
    router.push(h.href)
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-label="Search the console"
      className="m-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-card p-0 text-night shadow-[0_24px_60px_-12px_rgb(12_30_48/0.55)] backdrop:bg-night/60"
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search aria-hidden="true" className="size-5 text-muted-foreground" strokeWidth={1.75} />
        <input
          ref={input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, hits.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              go(hits[pick])
            }
          }}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={hits[pick] ? `hit-${hits[pick].key}` : undefined}
          placeholder="Search competitions and pages"
          className="h-14 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
        />
        <kbd className="rounded border border-border px-1.5 text-[12px] text-muted-foreground">Esc</kbd>
      </div>
      <ul id="palette-results" role="listbox" className="max-h-[55vh] overflow-y-auto py-2">
        {hits.length === 0 && <li className="px-4 py-3 text-[15px] text-muted-foreground">Nothing matches “{query}”.</li>}
        {hits.map((h, i) => (
          <li
            key={h.key}
            id={`hit-${h.key}`}
            role="option"
            aria-selected={i === pick}
            onMouseMove={() => setActive(i)}
            onClick={() => go(h)}
            className={cn('mx-2 cursor-pointer rounded-md px-3 py-2', i === pick && 'bg-ice')}
          >
            <span className="block text-[15px] font-semibold">{h.label}</span>
            <span className="block text-[13px] text-muted-foreground">{h.detail}</span>
          </li>
        ))}
      </ul>
    </dialog>
  )
}
