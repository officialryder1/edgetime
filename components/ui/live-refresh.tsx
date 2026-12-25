'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

/**
 * Fetches the page again every 30 seconds (or `every`) while it is on screen, so results arrive without reloading. It pauses in
 * a background tab and catches up when the tab returns. Shows when the page last updated.
 */
export function LiveRefresh({ renderedAt, timeZone, every = 30_000 }: { renderedAt: string; timeZone: string; every?: number }) {
  const router = useRouter()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let last = Date.now()
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      if (!navigator.onLine) return setFailed(true)
      setFailed(false)
      last = Date.now()
      router.refresh()
    }
    const timer = window.setInterval(tick, every)
    const onVisible = () => document.visibilityState === 'visible' && Date.now() - last > every && tick()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', tick)
    }
  }, [router, every])

  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(
    new Date(renderedAt),
  )
  return (
    <p className="flex items-center gap-2 text-[15px] text-muted-foreground" role={failed ? 'status' : undefined}>
      <span aria-hidden="true" className={failed ? 'size-2 rounded-full bg-muted-foreground' : 'size-2 rounded-full bg-sprint'} />
      {failed ? `No connection. Showing results as of ${time}.` : `Updates by itself. Last updated ${time}.`}
    </p>
  )
}
