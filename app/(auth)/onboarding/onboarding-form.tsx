'use client'

import { startTransition, useActionState, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AthleteDetailsFields } from '@/components/athlete/athlete-details-fields'
import { CheckDetails, DetailsList } from '@/components/athlete/details-list'
import { FormMessage } from '@/components/ui/field'
import { readOnboarding, type OnboardingValues } from '@/lib/athlete-profile'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { TERMS, TERMS_VERSION } from '@/lib/terms'
import { saveOnboarding } from './actions'

type Countries = { code: string; name: string }[]

/** `saved`: their details are already locked and only the terms are asked again. */
export function OnboardingForm({ values, next, countries, clubs, saved }: { values: OnboardingValues; next: string; countries: Countries; clubs: string[]; saved: boolean }) {
  const [state, action, pending] = useActionState(saveOnboarding, IDLE)
  // Remount after each answer from the server so the person's answers stay on screen.
  return <Fields key={JSON.stringify(state)} state={state} action={action} pending={pending} initial={values} next={next} countries={countries} clubs={clubs} saved={saved} />
}

function Fields({
  state,
  action,
  pending,
  initial,
  next,
  countries,
  clubs,
  saved,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  initial: OnboardingValues
  next: string
  countries: Countries
  clubs: string[]
  saved: boolean
}) {
  const v = { ...initial, ...state.values }
  const errors = state.fieldErrors ?? {}
  const form = useRef<HTMLFormElement>(null)
  const terms = useRef<HTMLDialogElement>(null)
  const [answers, setAnswers] = useState<OnboardingValues | null>(null)

  function review() {
    if (!form.current?.reportValidity()) return
    if (!saved) {
      const typed = new FormData(form.current)
      const read = readOnboarding(typed)
      // A date that does not exist, say: the server answers with the message beside the field.
      if (!read.ok) return startTransition(() => action(typed))
      setAnswers(read.values)
    }
    terms.current?.showModal()
  }

  return (
    <form
      ref={form}
      action={action}
      className="grid gap-7"
      // Pressing Enter in a field must show the terms too, not save without them.
      onSubmit={(e) => {
        if (terms.current?.open) return
        e.preventDefault()
        review()
      }}
    >
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <input type="hidden" name="next" value={next} />

      {saved ? <DetailsList values={initial} /> : <AthleteDetailsFields values={v} errors={errors} countries={countries} clubs={clubs} who="you" />}

      <Button type="button" size="lg" onClick={review}>
        {saved ? 'Read the terms' : 'Continue'}
      </Button>

      <dialog
        ref={terms}
        aria-labelledby="terms-title"
        className="m-auto max-h-[85dvh] flex-col open:flex w-[min(36rem,calc(100vw-2rem))] rounded-lg border border-border bg-line p-0 text-night backdrop:bg-night/60"
      >
        <div className="min-h-0 overflow-y-auto px-6 pt-6">
          {answers && (
            <div className="mb-7">
              <CheckDetails values={answers} own />
            </div>
          )}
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
        <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={() => terms.current?.close()}>
            {saved ? 'Not now' : 'Go back and edit'}
          </Button>
          <Button type="submit" name="terms_version" value={TERMS_VERSION} disabled={pending}>
            {pending ? 'Saving…' : saved ? 'I agree' : 'Details are right, I agree'}
          </Button>
        </div>
      </dialog>
    </form>
  )
}
