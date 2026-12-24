'use client'

import { useActionState, useState } from 'react'
import { addAgeGroup } from '@/app/(app)/competitions/program-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { AGE_GROUP_NAME_MAX, AGE_GROUP_PRESETS } from '@/lib/events'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {text}
    </p>
  ) : null
}

// ---------------------------------------------------------------- age groups

export function AgeGroupForm({ competitionId, taken }: { competitionId: string; taken: string[] }) {
  const [state, action, pending] = useActionState(addAgeGroup, IDLE)
  const values = state.status === 'error' ? (state.values ?? {}) : {}
  const [preset, setPreset] = useState(values.preset ?? '')
  const errors = state.fieldErrors ?? {}
  const options = AGE_GROUP_PRESETS.filter((p) => !taken.includes(p.name))

  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[14rem_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor="preset" className="text-[15px] font-semibold text-night">
            Add an age group
          </label>
          <Select
            id="preset"
            name="preset"
            defaultValue={values.preset ?? ''}
            onChange={(e) => setPreset(e.target.value)}
            aria-invalid={errors.preset ? true : undefined}
            aria-describedby={errors.preset ? 'preset-error' : undefined}
          >
            <option value="" disabled>
              Choose
            </option>
            {options.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
            <option value="custom">Something else…</option>
          </Select>
        </div>
        {preset !== 'custom' && (
          <Button type="submit" variant="outline" disabled={pending || !preset} className="sm:justify-self-start">
            {pending ? 'Adding…' : 'Add'}
          </Button>
        )}
      </div>
      <FieldError id="preset-error" text={errors.preset} />

      {preset === 'custom' && (
        <div className="grid gap-4 rounded-md border border-border p-4 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_auto] sm:items-end">
          <Field name="name" label="Name" maxLength={AGE_GROUP_NAME_MAX} defaultValue={values.name} error={errors.name} />
          <Field name="minAge" label="Youngest" inputMode="numeric" defaultValue={values.minAge} error={errors.minAge} />
          <Field name="maxAge" label="Oldest" inputMode="numeric" defaultValue={values.maxAge} error={errors.maxAge} />
          <Button type="submit" variant="outline" disabled={pending}>
            {pending ? 'Adding…' : 'Add'}
          </Button>
          <p className="text-sm text-muted-foreground sm:col-span-4">
            Ages count on the day set under Age groups in the competition’s details (31 December unless you changed it). Leave either end empty for no limit.
          </p>
        </div>
      )}
    </form>
  )
}
