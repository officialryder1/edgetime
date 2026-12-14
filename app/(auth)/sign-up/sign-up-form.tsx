'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { PasswordField } from '@/components/ui/password-field'
import { IDLE } from '@/lib/auth/form-state'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/auth/validation'
import { signUp } from '../actions'

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUp, IDLE)

  if (state.status === 'success') {
    return (
      <FormMessage tone="success">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1">
          We sent a confirmation link to <strong>{state.values?.email}</strong>. Open it to finish creating your account.
          It can take a minute or two; check your spam folder too.
        </p>
      </FormMessage>
    )
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <Field
        name="full_name"
        label="Full name"
        autoComplete="name"
        required
        maxLength={200}
        defaultValue={state.values?.full_name}
        error={state.fieldErrors?.full_name}
      />
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <PasswordField
        name="password"
        label="Password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={state.fieldErrors?.password}
      />
      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  )
}
