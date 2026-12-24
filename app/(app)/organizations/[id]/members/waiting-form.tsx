'use client'

import { useRef, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { decidePeople } from './actions'

/** Tick the athletes the club knows, one or all, and answer them together. `children` are the list rows. */
export function WaitingForm({ organizationId, children }: { organizationId: string; children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null)
  return (
    <form ref={form} action={decidePeople}>
      <input type="hidden" name="organization_id" value={organizationId} />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="mt-2 text-sprint-deep"
        onClick={() => {
          const boxes = [...form.current!.querySelectorAll<HTMLInputElement>('input[name=person]')]
          const tick = boxes.some((b) => !b.checked)
          for (const b of boxes) b.checked = tick
        }}
      >
        Tick or untick everyone
      </Button>
      <ul className="mt-1 divide-y divide-border border-y border-border">{children}</ul>
      <Answers />
    </form>
  )
}

function Answers() {
  const { pending } = useFormStatus()
  return (
    <div className="mt-4 flex flex-wrap gap-3">
      <Button type="submit" name="decision" value="accept" disabled={pending}>
        {pending ? 'Saving…' : 'Accept ticked'}
      </Button>
      <Button type="submit" name="decision" value="decline" variant="outline" disabled={pending}>
        Decline ticked
      </Button>
    </div>
  )
}
