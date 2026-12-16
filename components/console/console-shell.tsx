'use client'

import { Menu, Search, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { CommandPalette } from '@/components/console/command-palette'
import { competitionInPath, type ConsoleData } from '@/components/console/console-data'
import { ConsoleNav } from '@/components/console/console-nav'
import { Wordmark } from '@/components/site/wordmark'

/** The organizer console: a night sidebar on desktop, a header with a menu on phones, and Ctrl K search everywhere. */
export function ConsoleShell({ data, children }: { data: ConsoleData; children: ReactNode }) {
  const pathname = usePathname()
  const [searching, setSearching] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const currentId = competitionInPath(pathname)?.id ?? data.rememberedId

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setMenuOpen(false)
        setSearching(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  const search = () => {
    setMenuOpen(false)
    setSearching(true)
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-night lg:flex print:hidden">
        <div className="px-6 pt-6">
          <Wordmark tone="white" />
        </div>
        <div className="min-h-0 flex-1">
          <ConsoleNav data={data} onSearch={search} />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-2 bg-night px-4 py-3 lg:hidden print:hidden">
          <Wordmark tone="white" />
          <button
            type="button"
            onClick={search}
            aria-label="Search"
            className="ml-auto grid size-11 place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white"
          >
            <Search aria-hidden="true" className="size-5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-controls="console-menu"
            className="flex h-11 items-center gap-2 rounded-md px-3 text-[15px] font-semibold text-white hover:bg-white/10"
          >
            <Menu aria-hidden="true" className="size-5" strokeWidth={1.75} />
            Menu
          </button>
        </header>
        {children}
      </div>

      {menuOpen && (
        <div id="console-menu" role="dialog" aria-modal="true" aria-label="Console menu" className="fixed inset-0 z-40 flex flex-col bg-night lg:hidden print:hidden">
          <div className="flex items-center px-4 py-3">
            <Wordmark tone="white" />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="ml-auto flex h-11 items-center gap-2 rounded-md px-3 text-[15px] font-semibold text-white hover:bg-white/10"
            >
              <X aria-hidden="true" className="size-5" strokeWidth={1.75} />
              Close
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <ConsoleNav data={data} onSearch={search} onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <CommandPalette data={data} currentId={currentId} open={searching} onClose={() => setSearching(false)} />
    </div>
  )
}
