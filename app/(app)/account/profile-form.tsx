'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { IDLE } from '@/lib/auth/form-state'
import { updateProfile } from './actions'

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [state, action, pending] = useActionState(updateProfile, IDLE)
  const values = state.values ?? { full_name: fullName, phone }

  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <Field
        name="full_name"
        label="Full name"
        autoComplete="name"
        required
        maxLength={200}
        defaultValue={values.full_name}
        error={state.fieldErrors?.full_name}
      />
      <Field
        name="phone"
        label="Phone (optional)"
        type="tel"
        autoComplete="tel"
        maxLength={20}
        hint="Visible to you and to the admins of organizations you belong to."
        defaultValue={values.phone}
        error={state.fieldErrors?.phone}
      />
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save details'}
        </Button>
        {state.status === 'success' && (
          <p role="status" className="text-[15px] font-medium text-sprint-deep">
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}
