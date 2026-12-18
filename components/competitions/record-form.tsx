'use client'

import { useActionState } from 'react'
import { addRecord } from '@/app/(app)/competitions/record-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE } from '@/lib/auth/form-state'
import { RECORD_KINDS } from '@/lib/records'

/** Adds one record to an event; only the kinds it does not have yet are offered. */
export function RecordForm({ competitionId, eventId, taken, example }: { competitionId: string; eventId: string; taken: string[]; example: string }) {
  const [state, action, pending] = useActionState(addRecord, IDLE)
  const values = state.values ?? {}
  const errors = state.fieldErrors ?? {}
  const open = RECORD_KINDS.filter((k) => !taken.includes(k.kind))
  if (open.length === 0) return null
  const id = (name: string) => `${name}-${eventId}`
  return (
    <form key={JSON.stringify(state)} action={action} className="mt-3 grid gap-3" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="event_id" value={eventId} />
      <div className="grid gap-3 sm:grid-cols-[12rem_8rem_minmax(0,1fr)_6rem_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor={id('kind')} className="text-[15px] font-semibold text-night">
            Record
          </label>
          <Select id={id('kind')} name="kind" defaultValue={values.kind ?? open[open.length - 1]!.kind} aria-invalid={errors.kind ? true : undefined}>
            {open.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </Select>
        </div>
        <Field name="mark" id={id('mark')} label="Mark" placeholder={example} defaultValue={values.mark} error={errors.mark} inputMode="decimal" />
        <Field name="holder" id={id('holder')} label="Held by (optional)" defaultValue={values.holder} error={errors.holder} maxLength={120} />
        <Field name="year" id={id('year')} label="Year" placeholder="2019" defaultValue={values.year} error={errors.year} inputMode="numeric" maxLength={4} />
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? 'Adding…' : 'Add record'}
        </Button>
      </div>
      {errors.kind && <p className="text-sm font-medium text-destructive">{errors.kind}</p>}
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
    </form>
  )
}
