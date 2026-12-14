'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { NIGERIAN_STATES, ORG_KINDS, ORG_NAME_MAX, REGION_MAX } from '@/lib/orgs'
import { registerOrganization } from './actions'

type Country = { code: string; name: string }

export function RegisterForm({ countries }: { countries: Country[] }) {
  const [state, action, pending] = useActionState(registerOrganization, IDLE)
  // React clears a form after each action; remounting from the returned values keeps the
  // person's answers on screen after an error.
  return <RegisterFields key={JSON.stringify(state)} state={state} action={action} pending={pending} countries={countries} />
}

function RegisterFields({
  state,
  action,
  pending,
  countries,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  countries: Country[]
}) {
  const values = state.values ?? {}
  const [country, setCountry] = useState(values.country || 'NG')
  const [kindChosen, setKindChosen] = useState(false)
  const kindError = kindChosen ? undefined : state.fieldErrors?.kind

  return (
    <form action={action} className="grid gap-8" noValidate>
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}

      <Field
        name="name"
        label="Organization name"
        hint="As it appears on start lists and results, for example Lagos Athletics Club."
        autoComplete="organization"
        required
        maxLength={ORG_NAME_MAX}
        defaultValue={values.name}
        error={state.fieldErrors?.name}
      />

      <fieldset aria-describedby={kindError ? 'kind-error' : undefined} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">What kind of organization is it?</legend>
        <div className="mt-3 border-y border-border">
          {ORG_KINDS.map((kind) => (
            <label
              key={kind.value}
              className="group relative flex cursor-pointer items-start gap-4 border-b border-border py-3.5 pl-4 pr-3 transition-colors last:border-b-0 hover:bg-ice/60 has-[:checked]:bg-ice"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-[3px] bg-sprint-deep opacity-0 group-has-[:checked]:opacity-100"
              />
              <input
                type="radio"
                name="kind"
                value={kind.value}
                defaultChecked={values.kind === kind.value}
                onChange={() => setKindChosen(true)}
                required
                className="mt-1 size-5 shrink-0 accent-sprint-deep"
              />
              <span className="grid gap-0.5">
                <span className="font-semibold leading-snug text-night">{kind.label}</span>
                <span className="text-[15px] leading-snug text-muted-foreground">{kind.description}</span>
              </span>
            </label>
          ))}
        </div>
        {kindError && (
          <p id="kind-error" className="mt-2 text-sm font-medium text-destructive">
            {kindError}
          </p>
        )}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="country" className="text-[15px] font-semibold text-night">
            Country
          </label>
          <Select
            id="country"
            name="country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            aria-invalid={state.fieldErrors?.country ? true : undefined}
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
          {state.fieldErrors?.country && (
            <p className="text-sm font-medium text-destructive">{state.fieldErrors.country}</p>
          )}
        </div>
        <Field
          name="region"
          label={country === 'NG' ? 'State (optional)' : 'State or region (optional)'}
          maxLength={REGION_MAX}
          list={country === 'NG' ? 'ng-states' : undefined}
          autoComplete="address-level1"
          defaultValue={values.region}
          error={state.fieldErrors?.region}
        />
        <datalist id="ng-states">
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>

      <div className="grid gap-4 border-t border-border pt-6">
        <p className="max-w-[60ch] text-[15px] text-muted-foreground">
          You become this organization’s admin. An EdgeTime admin checks every new organization before it is
          listed publicly; you can set it up while you wait.
        </p>
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
          {pending ? 'Registering…' : 'Register organization'}
        </Button>
      </div>
    </form>
  )
}
