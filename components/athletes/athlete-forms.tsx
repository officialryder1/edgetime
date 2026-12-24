'use client'

import { useActionState } from 'react'
import { addAthlete, addClub, updateAthlete } from '@/app/(app)/organizations/[id]/athletes/actions'
import { ClubPicker } from '@/components/athlete/club-picker'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { GenderText } from '@/components/ui/gender-text'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { ATHLETE_SEXES, CLUB_SHORT_MAX, NAME_MAX } from '@/lib/athletes'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

type Option = { value: string; label: string }

export type AthleteValues = {
  firstName: string
  lastName: string
  sex: string
  dateOfBirth: string
  countryCode: string
  clubId: string
}

/** Adds an athlete, or edits one when `athleteId` is given. */
export function AthleteForm({
  organizationId,
  athleteId,
  initial,
  countries,
  clubs,
}: {
  organizationId: string
  athleteId?: string
  initial: AthleteValues
  countries: Option[]
  clubs: Option[]
}) {
  const [state, action, pending] = useActionState(athleteId ? updateAthlete : addAthlete, IDLE)
  const v = { ...initial, ...(state.values ?? {}) }
  const errors = state.fieldErrors ?? {}

  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="organization_id" value={organizationId} />
      {athleteId && <input type="hidden" name="id" value={athleteId} />}
      <Message state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="firstName" label="First name" autoComplete="off" maxLength={NAME_MAX} defaultValue={v.firstName} error={errors.firstName} />
        <Field name="lastName" label="Last name" autoComplete="off" maxLength={NAME_MAX} defaultValue={v.lastName} error={errors.lastName} />
      </div>

      <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,12rem)] sm:items-start">
        <fieldset aria-describedby={errors.sex ? 'sex-error' : undefined}>
          <legend className="text-[15px] font-semibold text-night">Sex</legend>
          <div className="mt-1.5 flex gap-2">
            {ATHLETE_SEXES.map((s) => (
              <label
                key={s.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border px-3.5 py-2.5 transition-colors hover:bg-ice/60 has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
              >
                <input type="radio" name="sex" value={s.value} defaultChecked={v.sex === s.value} className="size-[18px] accent-sprint-deep" />
                <span className="font-medium text-night"><GenderText>{s.label}</GenderText></span>
              </label>
            ))}
          </div>
          {errors.sex && (
            <p id="sex-error" className="mt-1.5 text-sm font-medium text-destructive">
              {errors.sex}
            </p>
          )}
        </fieldset>
        <Field
          name="dateOfBirth"
          label="Date of birth"
          type="date"
          defaultValue={v.dateOfBirth}
          error={errors.dateOfBirth}
          hint="Needed for age-group events."
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="clubId" className="text-[15px] font-semibold text-night">
            Club or school
          </label>
          <Select id="clubId" name="clubId" defaultValue={v.clubId}>
            <option value="">None</option>
            {clubs.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="countryCode" className="text-[15px] font-semibold text-night">
            Country they represent
          </label>
          <Select id="countryCode" name="countryCode" defaultValue={v.countryCode}>
            <option value="">Not set</option>
            {countries.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? 'Saving…' : athleteId ? 'Save changes' : 'Add athlete'}
      </Button>
    </form>
  )
}

export function ClubForm({ organizationId, clubs }: { organizationId: string; clubs: string[] }) {
  const [state, action, pending] = useActionState(addClub, IDLE)
  const values = state.status === 'error' ? (state.values ?? {}) : {}
  const errors = state.fieldErrors ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="organization_id" value={organizationId} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
        <ClubPicker name="name" label="Club or school" clubs={clubs} defaultValue={values.name} error={errors.name} />
        <Field
          name="shortName"
          label="Short name"
          maxLength={CLUB_SHORT_MAX}
          defaultValue={values.shortName}
          error={errors.shortName}
          placeholder="LAGSP"
        />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? 'Adding…' : 'Add club'}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">The short name is shown beside athletes’ names where space is tight.</p>
    </form>
  )
}
