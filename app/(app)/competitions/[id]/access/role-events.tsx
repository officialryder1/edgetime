'use client'

import { useActionState, useState } from 'react'
import { EventPicker, type PickEvent } from '@/components/competitions/event-picker'
import { Button } from '@/components/ui/button'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { setRoleEvents } from '../../access-actions'

/** Which events an official is for, with a button to change them. */
export function RoleEvents({ id, competitionId, name, events, current }: { id: string; competitionId: string; name: string; events: PickEvent[]; current: string[] | null }) {
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const next = await setRoleEvents(prev, form)
    if (next.status === 'success') setOpen(false)
    return next
  }, IDLE)
  return (
    <div className="col-span-full">
      <Button type="button" variant="link" aria-expanded={open} aria-label={`Change events: ${name}`} onClick={() => setOpen(!open)} className="min-h-11 px-0">
        {open ? 'Close' : 'Change events'}
      </Button>
      {open && (
        <form action={action} className="grid gap-4 pb-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="competition_id" value={competitionId} />
          <EventPicker events={events} initial={current} error={state.status === 'error' ? state.message : undefined} />
          <Button type="submit" disabled={pending} className="justify-self-start">
            {pending ? 'Saving…' : 'Save events'}
          </Button>
        </form>
      )}
    </div>
  )
}
