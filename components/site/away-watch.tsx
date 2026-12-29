'use client'

import { useEffect } from 'react'
import { AWAY_SECONDS, HERE } from '@/lib/auth/away'
import { isPrivatePath } from '@/lib/hosts'

const readHere = () => new RegExp(`(?:^|; )${HERE}=([^;]*)`).exec(document.cookie)?.[1]

/**
 * Keeps the "here" cookie alive while someone uses the page. Once it runs out (in every tab, they share it), a signed-in
 * page reloads and proxy.ts signs the person out. Pages that refresh by themselves do not count as someone being there.
 */
export function AwayWatch() {
  useEffect(() => {
    let seen = false
    let renewed = 0
    const check = () => {
      const domain = readHere()
      if (domain) seen = true
      // A reload, not a redirect: a form with unsaved changes still gets the browser's own warning. Offline it waits.
      else if (seen && navigator.onLine && isPrivatePath(location.pathname)) {
        seen = false
        location.reload()
      }
      return domain
    }
    const active = () => {
      if (Date.now() - renewed < 15_000) return
      const domain = check()
      if (!domain) return
      renewed = Date.now()
      const where = domain === '-' ? '' : `; domain=${domain}`
      const secure = location.protocol === 'https:' ? '; secure' : ''
      document.cookie = `${HERE}=${domain}; path=/; max-age=${AWAY_SECONDS}; samesite=lax${where}${secure}`
    }
    active()
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const
    events.forEach((e) => window.addEventListener(e, active, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 15_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, active))
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [])
  return null
}
