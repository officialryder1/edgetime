'use client'

import { useActionState } from 'react'
import { savePoints } from '@/app/(app)/competitions/scoring-actions'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { IDLE } from '@/lib/auth/form-state'
import { ordinal, SCORED_PLACES_MAX } from '@/lib/scoring'

/** One box per place: how many points an athlete gets for finishing there. */
export function PointsForm({ competitionId, points }: { competitionId: string; points: number[] }) {
  const [state, action, pending] = useActionState(savePoints, IDLE)
  return (
    <form key={JSON.stringify([state, points])} action={action} className="mt-4 max-w-xl" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      {state.message && (
        <div className="mb-4">
          <FormMessage tone={state.status === 'error' ? 'error' : 'success'}>{state.message}</FormMessage>
        </div>
      )}
      <fieldset>
        <legend className="text-[15px] font-semibold text-night">Points for each place</legend>
        <div className="mt-2 grid grid-cols-4 gap-3 sm:grid-cols-6">
          {Array.from({ length: SCORED_PLACES_MAX }, (_, i) => (
            <div key={i} className="grid gap-1">
              <label htmlFor={`place-${i + 1}`} className="text-[15px] text-muted-foreground">
                {ordinal(i + 1)}
              </label>
              <Input id={`place-${i + 1}`} name="points" inputMode="numeric" autoComplete="off" maxLength={2} defaultValue={state.values?.[`p${i}`] ?? points[i] ?? ''} className="tabular-nums" />
            </div>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 text-[15px] text-muted-foreground">Leave a box empty when that place gets no points.</p>
      <Button type="submit" variant="outline" disabled={pending} className="mt-4">
        {pending ? 'Saving…' : 'Save points'}
      </Button>
    </form>
  )
}
