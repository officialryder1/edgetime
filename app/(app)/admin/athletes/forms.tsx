'use client'

import { useActionState } from 'react'
import { AthleteDetailsFields } from '@/components/athlete/athlete-details-fields'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import type { OnboardingValues } from '@/lib/athlete-profile'
import { IDLE } from '@/lib/auth/form-state'
import { correctAthlete, correctPhone, findAccount } from './actions'

export function FindForm() {
  const [state, action, pending] = useActionState(findAccount, IDLE)
  return (
    <form action={action} className="grid gap-4" noValidate>
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <Field name="email" label="Account email" type="email" autoComplete="off" required defaultValue={state.values?.email} error={state.fieldErrors?.email} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? 'Finding…' : 'Find account'}
      </Button>
    </form>
  )
}

export function CorrectForm({ user, athlete, values, countries, clubs }: { user: string; athlete?: string; values: OnboardingValues; countries: { code: string; name: string }[]; clubs: string[] }) {
  const [state, action, pending] = useActionState(correctAthlete, IDLE)
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-7">
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <input type="hidden" name="user" value={user} />
      {athlete && <input type="hidden" name="athlete" value={athlete} />}
      <AthleteDetailsFields values={{ ...values, ...state.values }} errors={state.fieldErrors ?? {}} countries={countries} clubs={clubs} who="they" />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? 'Saving…' : 'Save correction'}
      </Button>
    </form>
  )
}

export function CorrectPhoneForm({ user, phone }: { user: string; phone: string }) {
  const [state, action, pending] = useActionState(correctPhone, IDLE)
  return (
    <form action={action} className="grid gap-4" noValidate>
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <input type="hidden" name="user" value={user} />
      <Field name="phone" label="Phone" type="tel" autoComplete="off" maxLength={20} hint="Leave empty to let them give it again." defaultValue={state.values?.phone ?? phone} error={state.fieldErrors?.phone} />
      <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
        {pending ? 'Saving…' : 'Save phone number'}
      </Button>
    </form>
  )
}
