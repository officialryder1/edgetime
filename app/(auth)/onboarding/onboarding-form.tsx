'use client'

import { useActionState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { CLUB_MAX, NAME_MAX, type OnboardingValues } from '@/lib/athlete-profile'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { TERMS, TERMS_VERSION } from '@/lib/terms'
import { saveOnboarding } from './actions'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: THIS_YEAR - 1929 }, (_, i) => THIS_YEAR - i)

export function OnboardingForm({ values, next }: { values: OnboardingValues; next: string }) {
  const [state, action, pending] = useActionState(saveOnboarding, IDLE)
  // Remount after each answer from the server so the person's answers stay on screen.
  return <Fields key={JSON.stringify(state)} state={state} action={action} pending={pending} initial={values} next={next} />
}

function Fields({
  state,
  action,
  pending,
  initial,
  next,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  initial: OnboardingValues
  next: string
}) {
  const v = { ...initial, ...state.values }
  const errors = state.fieldErrors ?? {}
  const form = useRef<HTMLFormElement>(null)
  const terms = useRef<HTMLDialogElement>(null)

  return (
    <form
      ref={form}
      action={action}
      className="grid gap-7"
      // Pressing Enter in a field must show the terms too, not save without them.
      onSubmit={(e) => {
        if (terms.current?.open) return
        e.preventDefault()
        if (form.current?.reportValidity()) terms.current?.showModal()
      }}
    >
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <input type="hidden" name="next" value={next} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="first_name" label="First name" autoComplete="given-name" required maxLength={NAME_MAX} defaultValue={v.first_name} error={errors.first_name} />
        <Field name="last_name" label="Last name" autoComplete="family-name" required maxLength={NAME_MAX} defaultValue={v.last_name} error={errors.last_name} />
      </div>

      <fieldset aria-describedby={errors.dob ? 'dob-error' : undefined} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">Date of birth</legend>
        <div className="mt-1.5 grid grid-cols-[5rem_minmax(0,1fr)_6.5rem] gap-2">
          <Select name="dob_day" aria-label="Day" required defaultValue={v.dob_day} autoComplete="bday-day">
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </Select>
          <Select name="dob_month" aria-label="Month" required defaultValue={v.dob_month} autoComplete="bday-month">
            <option value="">Month</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </Select>
          <Select name="dob_year" aria-label="Year" required defaultValue={v.dob_year} autoComplete="bday-year">
            <option value="">Year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </div>
        {errors.dob && (
          <p id="dob-error" className="mt-2 text-sm font-medium text-destructive">
            {errors.dob}
          </p>
        )}
      </fieldset>

      <fieldset aria-describedby={errors.sex ? 'sex-error' : 'sex-hint'} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">You compete in</legend>
        <p id="sex-hint" className="mt-0.5 text-sm text-muted-foreground">
          Decides which events you can enter.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[
            ['female', 'Women'],
            ['male', 'Men'],
          ].map(([value, label]) => (
            <label
              key={value}
              className="flex h-11 cursor-pointer items-center gap-3 rounded-md border border-input bg-line px-3 text-[16px] text-night has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
            >
              <input type="radio" name="sex" value={value} required defaultChecked={v.sex === value} className="size-5 accent-sprint-deep" />
              {label}
            </label>
          ))}
        </div>
        {errors.sex && (
          <p id="sex-error" className="mt-2 text-sm font-medium text-destructive">
            {errors.sex}
          </p>
        )}
      </fieldset>

      <Field
        name="club"
        label="Club or school (optional)"
        hint="Leave empty if you compete unattached."
        maxLength={CLUB_MAX}
        defaultValue={v.club}
        error={errors.club}
      />

      <Button type="button" size="lg" onClick={() => form.current?.reportValidity() && terms.current?.showModal()}>
        Continue
      </Button>

      <dialog
        ref={terms}
        aria-labelledby="terms-title"
        className="m-auto max-h-[85dvh] w-[min(36rem,calc(100vw-2rem))] rounded-lg border border-border bg-line p-0 text-night backdrop:bg-night/60"
      >
        <div className="max-h-[calc(85dvh-5.5rem)] overflow-y-auto px-6 pt-6">
          <h2 id="terms-title" className="text-[26px] font-extrabold italic leading-tight">
            Terms and conditions
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Draft for demonstration; the final terms will replace this text.</p>
          <dl className="mt-5 grid gap-4 pb-6">
            {TERMS.map((t) => (
              <div key={t.title}>
                <dt className="font-semibold">{t.title}</dt>
                <dd className="mt-0.5 text-[15px] text-muted-foreground">{t.text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={() => terms.current?.close()}>
            Not now
          </Button>
          <Button type="submit" name="terms_version" value={TERMS_VERSION} disabled={pending}>
            {pending ? 'Saving…' : 'I agree'}
          </Button>
        </div>
      </dialog>
    </form>
  )
}
