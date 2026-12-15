'use client'

import { useActionState } from 'react'
import { AthleteDetailsFields } from '@/components/athlete/athlete-details-fields'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import type { OnboardingValues } from '@/lib/athlete-profile'
import { IDLE } from '@/lib/auth/form-state'
import { saveManagedAthlete } from './actions'

/** Add an athlete to a coach's list (no id) or change one (with id). */
export function ManagedAthleteForm({
  id,
  values,
  countries,
  next,
}: {
  id?: string
  values: OnboardingValues
  countries: { code: string; name: string }[]
  next?: string
}) {
  const [state, action, pending] = useActionState(saveManagedAthlete, IDLE)
  return (
    // Remount after each answer from the server so the coach's answers stay on screen.
    <form key={JSON.stringify(state)} action={action} className="grid gap-7">
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      {id && <input type="hidden" name="id" value={id} />}
      {next && <input type="hidden" name="next" value={next} />}
      <AthleteDetailsFields values={{ ...values, ...state.values }} errors={state.fieldErrors ?? {}} countries={countries} who="they" />
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? 'Saving…' : id ? 'Save changes' : 'Add athlete'}
      </Button>
    </form>
  )
}
