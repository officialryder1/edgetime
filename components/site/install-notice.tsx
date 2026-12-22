'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { isAppleTouch, isQuiet, type InstallPrompt } from '@/lib/install'

const DISMISSED = 'edgetime-install-dismissed'

declare global {
  interface Window {
    edgetimeInstall?: InstallPrompt
  }
}

// Storage can be blocked by the browser's privacy settings; the notice then simply comes back next time.
function dismissedAt() {
  try {
    return localStorage.getItem(DISMISSED)
  } catch {
    return null
  }
}

/** Offers to put EdgeTime on the home screen, only where the browser can do it and it is not installed already. */
export function InstallNotice() {
  const [way, setWay] = useState<'button' | 'share' | null>(null)

  useEffect(() => {
    const check = () => {
      if (matchMedia('(display-mode: standalone)').matches || isQuiet(dismissedAt(), Date.now())) return
      if (window.edgetimeInstall) setWay('button')
      else if (isAppleTouch(navigator.userAgent, navigator.maxTouchPoints)) setWay('share')
    }
    const hide = () => setWay(null)
    check()
    window.addEventListener('edgetime-install', check)
    window.addEventListener('appinstalled', hide)
    return () => {
      window.removeEventListener('edgetime-install', check)
      window.removeEventListener('appinstalled', hide)
    }
  }, [])

  if (!way) return null

  const close = () => {
    try {
      localStorage.setItem(DISMISSED, String(Date.now()))
    } catch {}
    setWay(null)
  }
  const install = () => {
    void window.edgetimeInstall?.prompt()
    window.edgetimeInstall = undefined // the browser allows one use
    close()
  }

  return (
    // On phones it sits above the athlete tab bar.
    <section
      aria-label="Install EdgeTime"
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 rounded-lg bg-night p-4 text-line shadow-lg md:inset-x-auto md:right-4 md:bottom-4 md:w-96 print:hidden"
    >
      <div className="flex items-center gap-3">
        <Image src="/brand/edgetime-mark-white.png" alt="" width={655} height={417} className="h-auto w-12 shrink-0" />
        <div>
          <p className="text-[17px] font-semibold">Install EdgeTime</p>
          <p className="text-[15px] text-ice">
            {way === 'share' ? (
              <>
                Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
              </>
            ) : (
              'Open meets and live results straight from your home screen.'
            )}
          </p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" className="text-line" onClick={close}>
          {way === 'share' ? 'Got it' : 'Not now'}
        </Button>
        {way === 'button' && (
          <Button variant="inverse" onClick={install}>
            Install
          </Button>
        )}
      </div>
    </section>
  )
}
