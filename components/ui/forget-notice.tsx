'use client'

import { useEffect } from 'react'

/**
 * Takes ?notice=… out of the address once it has been shown, so a later change on the same page (which
 * re-renders it) does not show an old notice again, and reloading does not repeat it.
 */
export function ForgetNotice() {
  useEffect(() => {
    // A null state makes Next.js take the new address too; passing its own state back changes only the address bar.
    // The timer waits for Next.js to start listening, which on a full page load happens after this effect.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href)
      if (!url.searchParams.has('notice')) return
      url.searchParams.delete('notice')
      window.history.replaceState(null, '', url)
    })
    return () => clearTimeout(timer)
  }, [])
  return null
}
