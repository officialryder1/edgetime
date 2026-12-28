'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** A pop-up. Its heading needs the id "ask-title", or `labelledBy` when another pop-up can open on top of it; `children` get the function that closes it. */
export function Modal({ onClose, labelledBy = 'ask-title', children }: { onClose: () => void; labelledBy?: string; children: (close: () => void) => ReactNode }) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  useEffect(() => dialog?.showModal(), [dialog])
  return (
    <dialog
      ref={setDialog}
      aria-labelledby={labelledBy}
      // React passes the close of a pop-up opened from inside this one up to here too.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto max-h-[85dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-line p-0 text-night backdrop:bg-night/60"
    >
      <div className="p-5 sm:p-6">{children(() => dialog?.close())}</div>
    </dialog>
  )
}

/** The buttons under a pop-up: Cancel, then what it does. */
export function Ask({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <Button type="button" variant="outline" onClick={onClose}>
        Cancel
      </Button>
      {children}
    </div>
  )
}
