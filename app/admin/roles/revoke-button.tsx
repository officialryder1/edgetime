'use client'

import { useState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { revokeRole } from './actions'

/** Two steps, so a role is never removed by a stray tap. */
export function RevokeButton({ id, summary }: { id: string; summary: string }) {
  const [confirming, setConfirming] = useState(false)

  if (!confirming) {
    return (
      <Button type="button" size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setConfirming(true)}>
        Remove
      </Button>
    )
  }

  return (
    <form action={revokeRole} className="flex flex-wrap items-center gap-2" role="group" aria-label={`Remove ${summary}?`}>
      <input type="hidden" name="id" value={id} />
      <span className="text-[15px] font-medium text-night">Remove?</span>
      <ConfirmButton />
      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)} autoFocus>
        Keep
      </Button>
    </form>
  )
}

function ConfirmButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" size="sm" disabled={pending} className="bg-destructive hover:bg-destructive/85">
      {pending ? 'Removing…' : 'Yes, remove'}
    </Button>
  )
}
