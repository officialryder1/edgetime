'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { IDLE } from '@/lib/auth/form-state'
import { requestPasswordReset } from '../actions'

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, IDLE)

  if (state.status === 'success') {
    return (
      <FormMessage tone="success">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1">
          If <strong>{state.values?.email}</strong> has an EdgeTime account, a reset link is on its way. The link works once
          and expires after an hour.
        </p>
      </FormMessage>
    )
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending ? 'Sending…' : 'Send reset link'}
      </Button>
    </form>
  )
}
