'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { PasswordField } from '@/components/ui/password-field'
import { IDLE } from '@/lib/auth/form-state'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/auth/validation'
import { updatePassword } from '../actions'

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, IDLE)

  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <PasswordField
        name="password"
        label="New password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={state.fieldErrors?.password}
      />
      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending ? 'Saving…' : 'Save new password'}
      </Button>
    </form>
  )
}
