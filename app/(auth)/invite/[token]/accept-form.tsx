'use client'

import { useActionState } from 'react'
import { signOut } from '@/app/(auth)/actions'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { IDLE } from '@/lib/auth/form-state'
import { acceptInvite } from './actions'

export function AcceptForm({ token, signedInAs }: { token: string; signedInAs: string }) {
  const [state, action, pending] = useActionState(acceptInvite, IDLE)
  const wrongAccount = state.values?.reason === 'wrong_email'

  return (
    <div className="grid gap-5">
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <p className="text-[15px] text-muted-foreground">
        You’re signed in as <strong className="font-semibold text-night">{signedInAs}</strong>.
      </p>
      {wrongAccount ? (
        <form action={signOut}>
          <Button type="submit" size="lg" className="w-full">
            Sign out and use another account
          </Button>
        </form>
      ) : (
        <form action={action}>
          <input type="hidden" name="token" value={token} />
          <Button type="submit" size="lg" disabled={pending} className="w-full">
            {pending ? 'Joining…' : 'Accept invitation'}
          </Button>
        </form>
      )}
    </div>
  )
}
