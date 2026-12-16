'use client'

import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

// Athletes and coaches sign in here on the public site; organizers on the console's own address. Plain links, not
// client navigation, because the organizer link answers with a redirect to another address.
export const SIGN_IN_CHOICES = [
  { href: '/sign-in', title: 'Sign in', detail: 'Athletes and coaches' },
  { href: '/organizer-login', title: 'Organizer login', detail: 'Run competitions in the console' },
] as const

/** The header's Sign in button: opens a short list of the two ways in. Closes on Escape or a click elsewhere. */
export function SignInMenu({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const panelId = useId()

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

  return (
    <div ref={box} className={cn('relative', className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-night/25 bg-background px-3 text-[15px] font-semibold text-night transition-colors hover:bg-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint-deep"
      >
        Sign in
        <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-lg border border-border bg-background shadow-[0_18px_30px_-20px_rgba(12,30,48,.55)]"
      >
        <ul>
          {SIGN_IN_CHOICES.map((c, i) => (
            <li key={c.href} className={cn(i > 0 && 'border-t border-border')}>
              <a href={c.href} className="block px-4 py-3 hover:bg-ice focus-visible:bg-ice focus-visible:outline-none">
                <span className="block text-[15px] font-semibold text-night">{c.title}</span>
                <span className="block text-[13px] text-muted-foreground">{c.detail}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
