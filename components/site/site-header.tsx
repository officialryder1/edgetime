'use client'

import { Menu, X } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { Wordmark } from '@/components/site/wordmark'
import { Button } from '@/components/ui/button'

const SECTIONS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#timing', label: 'Timing' },
  { href: '#meet-day', label: 'Meet day' },
  { href: '#questions', label: 'Questions' },
]

export const REGISTER_HREF = '/sign-up?next=/organizations/new'

/**
 * Public header. Sign in stays visible at every width; on phones the section links fold into
 * a menu that opens below the bar and closes on Escape or when a link is chosen.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="relative z-20 border-b border-border/70 bg-line">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-3.5 sm:px-8 md:py-4">
        <Wordmark />

        <nav aria-label="Sections" className="ml-6 hidden items-center gap-6 md:flex">
          {SECTIONS.map((s) => (
            <a key={s.href} href={s.href} className="text-[15px] font-medium text-night/75 transition-colors hover:text-night">
              {s.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link href="/results" className="hidden rounded-md px-2.5 py-2 text-[15px] font-semibold text-night hover:bg-ice md:inline-block">
            Results
          </Link>
          <Button asChild variant="outline" size="sm" className="border-night/25 text-[15px] font-semibold text-night">
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button asChild size="sm" className="hidden text-[15px] font-semibold md:inline-flex">
            <Link href={REGISTER_HREF}>Register your organization</Link>
          </Button>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
            className="-mr-2 grid size-11 place-items-center rounded-md text-night hover:bg-ice md:hidden"
          >
            {open ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
          </button>
        </div>
      </div>

      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-full border-b border-border bg-line shadow-[0_18px_30px_-24px_rgba(12,30,48,.6)] md:hidden"
      >
        <nav aria-label="Sections" className="px-5 pb-6 pt-2">
          <ul>
            <li className="border-b border-border">
              <Link href="/results" onClick={() => setOpen(false)} className="block py-3.5 text-[18px] font-bold italic text-night">
                Results
              </Link>
            </li>
            {SECTIONS.map((s) => (
              <li key={s.href} className="border-b border-border">
                <a
                  href={s.href}
                  onClick={() => setOpen(false)}
                  className="block py-3.5 text-[18px] font-bold italic text-night"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-5 grid gap-3">
            <Button asChild size="lg">
              <Link href={REGISTER_HREF}>Register your organization</Link>
            </Button>
            <p className="text-center text-[15px] text-muted-foreground">
              Athlete or coach?{' '}
              <Link href="/sign-up" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </nav>
      </div>
    </header>
  )
}
