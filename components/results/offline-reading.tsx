'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { savePage } from '@/lib/offline'

const SAVE_AGAIN_MS = 5 * 60_000

/**
 * Keeps the public page on screen for reading without a connection (lib/offline.ts, public/sw.js). `renderedAt`
 * changes when a live page refreshes itself, so its saved copy is renewed too, every five minutes at most.
 */
export function OfflineReading({ renderedAt }: { renderedAt: string }) {
  const pathname = usePathname()
  const query = useSearchParams().toString()
  const url = query ? `${pathname}?${query}` : pathname
  const opened = useRef(url + renderedAt)
  const saved = useRef(new Map<string, number>())

  useEffect(() => {
    // Not in every browser or privacy mode; reading online works the same without it.
    if (!('serviceWorker' in navigator) || !('caches' in window)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])

  useEffect(() => {
    // Fresh content has replaced the saved copy this page started from.
    if (opened.current !== url + renderedAt) document.getElementById('offline-copy')?.remove()
    if (!('caches' in window) || Date.now() - (saved.current.get(url) ?? 0) < SAVE_AGAIN_MS) return
    // After the page has settled, so saving never slows it down.
    const timer = window.setTimeout(() => {
      saved.current.set(url, Date.now())
      const loaded = performance
        .getEntriesByType('resource')
        .map((r) => r.name.replace(location.origin, ''))
        .filter((path) => /^\/(_next\/(static|image)|flags|brand)\b/.test(path))
      savePage(url, loaded).catch(() => saved.current.delete(url))
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [url, renderedAt])

  return null
}
