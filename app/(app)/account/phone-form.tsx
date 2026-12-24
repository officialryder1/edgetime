'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { IDLE } from '@/lib/auth/form-state'
import { savePhone } from './actions'

/** An athlete gives their phone number once; after that it is read-only. */
export function PhoneForm() {
  const [state, action, pending] = useActionState(savePhone, IDLE)
  return (
    <form action={action} className="grid gap-4" noValidate>
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <Field
        name="phone"
        label="Phone (optional)"
        type="tel"
        autoComplete="tel"
        maxLength={20}
        hint="Check it before you save. Once saved, it can’t be changed."
        defaultValue={state.values?.phone}
        error={state.fieldErrors?.phone}
      />
      <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
        {pending ? 'Saving…' : 'Save phone number'}
      </Button>
    </form>
  )
}
