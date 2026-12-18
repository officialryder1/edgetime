'use client'

import { Check } from 'lucide-react'
import { useActionState } from 'react'
import { checkIn } from '@/app/(app)/competitions/check-in-actions'
import { IDLE } from '@/lib/auth/form-state'
import { cn } from '@/lib/utils'

/** One tap checks an athlete in; tapping again checks them out. Big enough for a phone in the call room. */
export function CheckInButton({ competitionId, entryId, checkedIn, name }: { competitionId: string; entryId: string; checkedIn: boolean; name: string }) {
  const [state, action, pending] = useActionState(checkIn, IDLE)
  const on = state.values?.in !== undefined ? state.values.in === 'true' : checkedIn
  return (
    <form action={action} className="flex shrink-0 flex-col items-end gap-1">
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="entry_id" value={entryId} />
      <input type="hidden" name="in" value={String(!on)} />
      <button
        type="submit"
        disabled={pending}
        aria-pressed={on}
        aria-label={on ? `${name} is checked in. Tap to undo.` : `Check in ${name}`}
        className={cn(
          'inline-flex min-h-12 min-w-28 items-center justify-center gap-2 rounded-md px-3 text-[16px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-70',
          on ? 'bg-sprint-deep text-white hover:bg-night' : 'border-2 border-sprint-deep bg-white text-sprint-deep hover:bg-ice',
        )}
      >
        {on && <Check aria-hidden className="size-5" />}
        {pending ? 'Saving…' : on ? 'Checked in' : 'Check in'}
      </button>
      {state.status === 'error' && state.message && (
        <span role="alert" className="text-[13px] font-medium text-destructive">
          {state.message}
        </span>
      )}
    </form>
  )
}
