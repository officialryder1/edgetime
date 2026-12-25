'use client'

import { Camera } from 'lucide-react'
import { startTransition, useActionState, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AthleteDetailsFields } from '@/components/athlete/athlete-details-fields'
import { CheckDetails, DetailsList } from '@/components/athlete/details-list'
import { Avatar } from '@/components/ui/avatar'
import { FormMessage } from '@/components/ui/field'
import { readOnboarding, type OnboardingValues } from '@/lib/athlete-profile'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { squareJpeg } from '@/lib/square-jpeg'
import { TERMS, TERMS_VERSION } from '@/lib/terms'
import { saveOnboarding } from './actions'

type Countries = { code: string; name: string }[]
/** `blob` is missing for a picture the account already has. */
type Photo = { url: string; blob?: Blob }

/** `saved`: their details are already locked and only the terms are asked again. */
export function OnboardingForm({ values, next, countries, clubs, saved, photo: had }: { values: OnboardingValues; next: string; countries: Countries; clubs: string[]; saved: boolean; photo: string | null }) {
  const [state, action, pending] = useActionState(saveOnboarding, IDLE)
  // Kept here, outside the part that remounts, so a mistake elsewhere does not lose the picture.
  const [photo, setPhoto] = useState<Photo | null>(had ? { url: had } : null)
  const send = (form: FormData) => {
    if (photo?.blob) form.set('photo', photo.blob, 'photo.jpg')
    action(form)
  }
  // Remount after each answer from the server so the person's answers stay on screen.
  return <Fields key={JSON.stringify(state)} state={state} action={send} pending={pending} initial={values} next={next} countries={countries} clubs={clubs} saved={saved} photo={photo} onPhoto={setPhoto} />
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
  photo,
  onPhoto,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  initial: OnboardingValues
  next: string
  countries: Countries
  clubs: string[]
  saved: boolean
  photo: Photo | null
  onPhoto: (photo: Photo) => void
}) {
  const v = { ...initial, ...state.values }
  const errors = state.fieldErrors ?? {}
  const form = useRef<HTMLFormElement>(null)
  const terms = useRef<HTMLDialogElement>(null)
  const [answers, setAnswers] = useState<OnboardingValues | null>(null)
  const [photoError, setPhotoError] = useState(errors.photo)

  function review() {
    if (!saved && !photo) {
      setPhotoError('Add a picture of yourself to continue.')
      document.getElementById('photo-button')?.focus()
      return
    }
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

      {saved ? (
        <DetailsList values={initial} />
      ) : (
        <>
          <PhotoField photo={photo} error={photoError} onError={setPhotoError} onPhoto={onPhoto} />
          <AthleteDetailsFields values={v} errors={errors} countries={countries} clubs={clubs} who="you" />
        </>
      )}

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
              {photo && <Avatar src={photo.url} name={`${answers.first_name} ${answers.last_name}`} className="mb-4 size-20" />}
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

/** Their picture, required: chosen here, saved together with the details. */
function PhotoField({ photo, error, onError, onPhoto }: { photo: Photo | null; error?: string; onError: (error?: string) => void; onPhoto: (photo: Photo) => void }) {
  const input = useRef<HTMLInputElement>(null)

  async function choose(file: File | undefined) {
    if (!file) return
    try {
      const blob = await squareJpeg(file)
      onPhoto({ blob, url: URL.createObjectURL(blob) })
      onError(undefined)
    } catch {
      onError('This file could not be opened as a picture. Try a JPEG or PNG photo.')
    }
    if (input.current) input.current.value = ''
  }

  return (
    <div role="group" aria-labelledby="photo-label" className="grid gap-2">
      <p id="photo-label" className="text-[15px] font-semibold text-night">
        Your picture
      </p>
      <div className="flex items-center gap-5">
        {photo ? (
          <Avatar src={photo.url} name="" className="size-24" />
        ) : (
          <span aria-hidden="true" className="inline-flex size-24 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-border bg-ice text-sprint-deep">
            <Camera className="size-8" />
          </span>
        )}
        <div className="grid justify-items-start gap-2">
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Profile picture file" onChange={(e) => choose(e.target.files?.[0])} />
          <Button id="photo-button" type="button" variant="outline" aria-describedby={error ? 'photo-hint photo-error' : 'photo-hint'} onClick={() => input.current?.click()}>
            {photo ? 'Choose another' : 'Add a picture'}
          </Button>
          <p id="photo-hint" className="max-w-[42ch] text-sm text-muted-foreground">
            A clear photo of your face. Only you, EdgeTime and organizers of meets you enter see it. Once saved, it can’t be changed.
          </p>
        </div>
      </div>
      {error && (
        <p id="photo-error" role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
