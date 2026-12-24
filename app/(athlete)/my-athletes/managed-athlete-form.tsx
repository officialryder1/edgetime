'use client'

import { startTransition, useActionState, useRef, useState } from 'react'
import { AthleteDetailsFields } from '@/components/athlete/athlete-details-fields'
import { CheckDetails } from '@/components/athlete/details-list'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { readOnboarding, type OnboardingValues } from '@/lib/athlete-profile'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { addManagedAthlete } from './actions'

type Props = { values: OnboardingValues; countries: { code: string; name: string }[]; clubs: string[]; next?: string }

/** Add an athlete to a coach's list, with a last look before their details lock. */
export function ManagedAthleteForm(props: Props) {
  const [state, action, pending] = useActionState(addManagedAthlete, IDLE)
  // Remount after each answer from the server so the coach's answers stay on screen.
  return <Fields key={JSON.stringify(state)} {...props} state={state} action={action} pending={pending} />
}

function Fields({ values, countries, clubs, next, state, action, pending }: Props & { state: FormState; action: (form: FormData) => void; pending: boolean }) {
  const form = useRef<HTMLFormElement>(null)
  const check = useRef<HTMLDialogElement>(null)
  const [answers, setAnswers] = useState<OnboardingValues | null>(null)

  function review() {
    if (!form.current?.reportValidity()) return
    const typed = new FormData(form.current)
    const read = readOnboarding(typed)
    // A date that does not exist, say: the server answers with the message beside the field.
    if (!read.ok) return startTransition(() => action(typed))
    setAnswers(read.values)
    check.current?.showModal()
  }

  return (
    <form
      ref={form}
      action={action}
      className="grid gap-7"
      // Pressing Enter in a field must show the check too, not save without it.
      onSubmit={(e) => {
        if (check.current?.open) return
        e.preventDefault()
        review()
      }}
    >
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      {next && <input type="hidden" name="next" value={next} />}
      <AthleteDetailsFields values={{ ...values, ...state.values }} errors={state.fieldErrors ?? {}} countries={countries} clubs={clubs} who="they" />
      <Button type="button" size="lg" onClick={review} className="w-full sm:w-auto sm:justify-self-start">
        Add athlete
      </Button>

      <dialog
        ref={check}
        aria-labelledby="check-title"
        className="m-auto max-h-[85dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-line p-5 text-night backdrop:bg-night/60"
      >
        {answers && <CheckDetails values={answers} own={false} />}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => check.current?.close()}>
            Go back and edit
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save athlete'}
          </Button>
        </div>
      </dialog>
    </form>
  )
}
