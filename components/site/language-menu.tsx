'use client'

import { Check, Globe } from 'lucide-react'
import { useId } from 'react'
import { useDropdown } from '@/components/ui/use-dropdown'
import { LANGUAGES } from '@/lib/languages'

/** The language choice in the public header. Only English works today, so the others cannot be picked yet. */
export function LanguageMenu() {
  const { open, setOpen, box } = useDropdown()
  const panelId = useId()
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Language: English"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-[15px] font-semibold text-line hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint"
      >
        <Globe aria-hidden="true" className="size-5 sm:size-[18px]" strokeWidth={1.75} />
        <span className="hidden sm:inline">English</span>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 top-full z-30 mt-2 w-52 overflow-hidden sm:w-60 rounded-lg border border-border bg-background shadow-[0_18px_30px_-20px_rgba(12,30,48,.55)]"
      >
        <ul aria-label="Languages" className="divide-y divide-border">
          {LANGUAGES.map((l, i) => (
            <li key={l.code} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-[15px]">
              <span lang={l.code} className={i === 0 ? 'font-semibold text-night' : 'text-muted-foreground'}>
                {l.label}
              </span>
              {i === 0 ? (
                <span className="flex items-center gap-1 text-[13px] font-semibold text-sprint-deep">
                  <Check aria-hidden="true" className="size-4" /> In use
                </span>
              ) : (
                <span className="text-[13px] text-muted-foreground">Coming later</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
