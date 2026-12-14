'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { ORG_ROLES, ROLE_LABELS, type AppRole } from '@/lib/orgs'
import { grantRole } from './actions'

const ROLE_CHOICES: AppRole[] = [...ORG_ROLES, 'platform_admin']

type Org = { id: string; name: string }

export function GrantForm({ organizations }: { organizations: Org[] }) {
  const [state, action, pending] = useActionState(grantRole, IDLE)
  // React clears a form after each action; remounting from the returned values restores the
  // choices after an error, and starts clean (keeping role and organization) after a success.
  return <GrantFields key={JSON.stringify(state)} state={state} action={action} pending={pending} organizations={organizations} />
}

function GrantFields({
  state,
  action,
  pending,
  organizations,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  organizations: Org[]
}) {
  const values = state.values ?? {}
  const [role, setRole] = useState<string>(values.role || 'org_admin')
  const emailRef = useRef<HTMLInputElement>(null)
  const needsOrg = ORG_ROLES.includes(role as AppRole)

  // After a successful grant, put the cursor back in the email field for the next person.
  useEffect(() => {
    if (state.status === 'success') emailRef.current?.focus()
  }, [state.status])

  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      {state.status === 'success' && <FormMessage tone="success">{state.message}</FormMessage>}

      <Field
        ref={emailRef}
        name="email"
        label="Their email"
        type="email"
        autoComplete="off"
        required
        defaultValue={state.status === 'success' ? '' : values.email}
        error={state.fieldErrors?.email}
      />

      <div className="grid gap-1.5">
        <label htmlFor="role" className="text-[15px] font-semibold text-night">
          Role
        </label>
        <Select id="role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          {ROLE_CHOICES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        {role === 'platform_admin' && (
          <p className="text-sm font-medium text-destructive">
            Platform admins can see and change everything on EdgeTime. Grant this only to staff.
          </p>
        )}
      </div>

      {needsOrg && (
        <div className="grid gap-1.5">
          <label htmlFor="organization_id" className="text-[15px] font-semibold text-night">
            Organization
          </label>
          <Select
            id="organization_id"
            name="organization_id"
            defaultValue={values.organization_id ?? ''}
            aria-invalid={state.fieldErrors?.organization_id ? true : undefined}
            disabled={organizations.length === 0}
          >
            <option value="" disabled>
              {organizations.length ? 'Choose an organization' : 'No organizations registered yet'}
            </option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
          {state.fieldErrors?.organization_id && (
            <p className="text-sm font-medium text-destructive">{state.fieldErrors.organization_id}</p>
          )}
        </div>
      )}

      <Button type="submit" disabled={pending} className="sm:justify-self-start">
        {pending ? 'Granting…' : 'Grant role'}
      </Button>
    </form>
  )
}
