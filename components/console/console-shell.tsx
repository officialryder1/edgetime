'use client'

import { Menu, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { CommandPalette } from '@/components/console/command-palette'
import { competitionInPath, type ConsoleData } from '@/components/console/console-data'
import { ConsoleNav } from '@/components/console/console-nav'
import { Wordmark } from '@/components/site/wordmark'
import { SIDEBAR_HIDDEN } from '@/lib/hosts'

/**
 * The organizer console: a night sidebar on desktop (which can be hidden, leaving the phone header with a button to
 * bring it back), a header with a menu on phones, and Ctrl K search everywhere.
 */
export function ConsoleShell({ data, sidebarHidden, children }: { data: ConsoleData; sidebarHidden: boolean; children: ReactNode }) {
  const pathname = usePathname()
  const [searching, setSearching] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hidden, setHidden] = useState(sidebarHidden)
  const toggleSidebar = (hide: boolean) => {
    setHidden(hide)
    // A cookie, not localStorage, so the server draws the right layout on the next page and nothing jumps.
    document.cookie = `${SIDEBAR_HIDDEN}=${hide ? 1 : 0}; path=/; max-age=31536000; samesite=lax`
    // The button just pressed disappears, so keep keyboard focus on the one that replaces it.
    requestAnimationFrame(() => document.getElementById(hide ? 'show-sidebar' : 'hide-sidebar')?.focus())
  }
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
    <div className={hidden ? 'min-h-dvh' : 'min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]'}>
      <aside id="console-sidebar" className={`sticky top-0 hidden h-dvh flex-col bg-night print:hidden ${hidden ? '' : 'lg:flex'}`}>
        <div className="flex items-center justify-between gap-2 pl-6 pr-3 pt-4">
          <Wordmark tone="white" />
          <button
            id="hide-sidebar"
            type="button"
            onClick={() => toggleSidebar(true)}
            aria-label="Hide sidebar"
            aria-controls="console-sidebar"
            aria-expanded="true"
            title="Hide sidebar"
            className="grid size-11 place-items-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint"
          >
            <PanelLeftClose aria-hidden="true" className="size-5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <ConsoleNav data={data} onSearch={search} />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className={`sticky top-0 z-20 flex items-center gap-2 bg-night px-4 py-3 print:hidden ${hidden ? '' : 'lg:hidden'}`}>
          {hidden && (
            <button
              id="show-sidebar"
              type="button"
              onClick={() => toggleSidebar(false)}
              aria-controls="console-sidebar"
              aria-expanded="false"
              className="hidden h-11 items-center gap-2 rounded-md px-3 text-[15px] font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint lg:flex"
            >
              <PanelLeftOpen aria-hidden="true" className="size-5" strokeWidth={1.75} />
              Show sidebar
            </button>
          )}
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
            className="flex h-11 items-center gap-2 rounded-md px-3 text-[15px] font-semibold text-white hover:bg-white/10 lg:hidden"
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
