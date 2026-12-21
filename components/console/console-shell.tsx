'use client'

import { Menu, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { CommandPalette } from '@/components/console/command-palette'
import { competitionInPath, type ConsoleData } from '@/components/console/console-data'
import { ConsoleNav } from '@/components/console/console-nav'
import { Wordmark } from '@/components/site/wordmark'
import { SIDEBAR_COLLAPSED } from '@/lib/hosts'

/**
 * The organizer console: a night sidebar on desktop (which shrinks to a strip of icons, as in VS Code, and slides out
 * over the page while the mouse rests on the strip or keyboard focus is in it), a header with a menu on phones, and
 * Ctrl K search everywhere.
 */
export function ConsoleShell({ data, sidebarCollapsed, children }: { data: ConsoleData; sidebarCollapsed: boolean; children: ReactNode }) {
  const pathname = usePathname()
  const [searching, setSearching] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(sidebarCollapsed)
  // Collapsed, the full sidebar slides out over the page while the mouse rests on the strip or focus is inside it.
  const [peek, setPeek] = useState(false)
  const peekTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const peekLater = (show: boolean, ms: number) => {
    clearTimeout(peekTimer.current)
    peekTimer.current = setTimeout(() => setPeek(show), ms)
  }
  const open = !collapsed || peek
  const toggleSidebar = () => {
    clearTimeout(peekTimer.current)
    setPeek(false)
    setCollapsed(!collapsed)
    // A cookie, not localStorage, so the server draws the right width on the next page and nothing jumps.
    document.cookie = `${SIDEBAR_COLLAPSED}=${collapsed ? 0 : 1}; path=/; max-age=31536000; samesite=lax`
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

  useEffect(() => () => clearTimeout(peekTimer.current), [])

  useEffect(() => {
    if (!peek) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPeek(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [peek])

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
    <div className={`min-h-dvh lg:grid ${collapsed ? 'lg:grid-cols-[4.5rem_minmax(0,1fr)]' : 'lg:grid-cols-[17rem_minmax(0,1fr)]'}`}>
      <aside id="console-sidebar" className="sticky top-0 z-30 hidden h-dvh bg-night lg:block print:hidden">
        <div
          onPointerEnter={(e: PointerEvent) => collapsed && e.pointerType === 'mouse' && peekLater(true, 180)}
          onPointerLeave={(e: PointerEvent) => collapsed && e.pointerType === 'mouse' && peekLater(false, 250)}
          onFocus={() => collapsed && peekLater(true, 0)}
          onBlur={(e: FocusEvent) => collapsed && !e.currentTarget.contains(e.relatedTarget) && peekLater(false, 0)}
          className={`absolute inset-y-0 left-0 flex flex-col overflow-hidden bg-night transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none ${
            open ? 'w-[17rem]' : 'w-[4.5rem]'
          } ${peek ? 'shadow-[8px_0_32px_rgb(0_0_0/0.35)]' : ''}`}
        >
        <div className={`flex items-center pt-4 ${open ? 'justify-between gap-2 pl-6 pr-3' : 'justify-center'}`}>
          {open && <Wordmark tone="white" />}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? 'Keep sidebar open' : 'Collapse sidebar'}
            aria-controls="console-sidebar"
            aria-expanded={!collapsed}
            title={collapsed ? 'Keep sidebar open' : 'Collapse sidebar'}
            className="grid size-11 place-items-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-5" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-5" strokeWidth={1.75} />
            )}
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <ConsoleNav data={data} onSearch={search} collapsed={!open} />
        </div>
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
