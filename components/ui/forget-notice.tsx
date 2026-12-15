'use client'

import { useEffect } from 'react'

/**
 * Takes ?notice=… out of the address once it has been shown, so a later change on the same page (which
 * re-renders it) does not show an old notice again, and reloading does not repeat it.
 */
export function ForgetNotice() {
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('notice')) return
    url.searchParams.delete('notice')
    window.history.replaceState(window.history.state, '', url)
  }, [])
  return null
}
