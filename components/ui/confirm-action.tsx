'use client'

import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'

/**
 * A quiet button that asks once more before running a server action, so nothing is removed by a
 * stray tap. `fields` become hidden inputs on the form.
 */
export function ConfirmAction({
  action,
  fields,
  label,
  question,
  confirmLabel,
  pendingLabel,
  summary,
  prominent = false,
}: {
  action: (form: FormData) => void | Promise<void>
  fields: Record<string, string>
  label: string
  question: string
  confirmLabel: string
  pendingLabel: string
  /** What is being acted on, for screen readers: "Remove Ada Obi, coach?" */
  summary: string
  /** A red outlined button with a bin, for an action people look for. */
  prominent?: boolean
}) {
  const [confirming, setConfirming] = useState(false)

  if (!confirming) {
    return (
      <Button
        type="button"
        size={prominent ? 'default' : 'sm'}
        variant={prominent ? 'outline' : 'ghost'}
        className={prominent ? 'border-destructive text-destructive hover:bg-destructive hover:text-white' : 'text-muted-foreground'}
        aria-label={`${label}: ${summary}`}
        onClick={() => setConfirming(true)}
      >
        {prominent && <Trash2 aria-hidden="true" />}
        {label}
      </Button>
    )
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-2" role="group" aria-label={`${question} ${summary}`}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <span className="text-[15px] font-medium text-night">{question}</span>
      <Submit confirmLabel={confirmLabel} pendingLabel={pendingLabel} />
      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)} autoFocus>
        Keep
      </Button>
    </form>
  )
}

function Submit({ confirmLabel, pendingLabel }: { confirmLabel: string; pendingLabel: string }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" size="sm" disabled={pending} className="bg-destructive hover:bg-destructive/85">
      {pending ? pendingLabel : confirmLabel}
    </Button>
  )
}
