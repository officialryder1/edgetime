'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { changePassword } from '@/app/(auth)/actions'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { PasswordField } from '@/components/ui/password-field'
import { IDLE } from '@/lib/auth/form-state'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/auth/validation'

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(changePassword, IDLE)
  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message && <FormMessage tone={state.status === 'success' ? 'success' : 'error'}>{state.message}</FormMessage>}
      {/* Tells a password manager which saved login this is. */}
      <input type="text" name="username" autoComplete="username" defaultValue={email} readOnly hidden />
      <PasswordField name="current" label="Current password" autoComplete="current-password" required error={state.fieldErrors?.current} />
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
      <PasswordField name="repeat" label="New password again" autoComplete="new-password" required error={state.fieldErrors?.repeat} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Changing…' : 'Change password'}
        </Button>
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
          Forgot your current password?
        </Link>
      </div>
    </form>
  )
}
