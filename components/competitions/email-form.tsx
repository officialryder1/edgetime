'use client'

import { useRef, useState, useTransition } from 'react'
import { emailRegistered } from '@/app/(app)/competitions/email-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Ask, Modal } from '@/components/ui/modal'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { AUDIENCES, MEET_BODY_MAX, MEET_SUBJECT_MAX, people, type Audience } from '@/lib/meet-email'
import { cn } from '@/lib/utils'

const HINTS: Record<Audience, string> = {
  all: 'Waiting and accepted. Not those you declined.',
  accepted: 'Those with an entry in the meet now.',
}

/** Write one message, look at it once more, then send it to everyone chosen. */
export function EmailForm({ competitionId, counts }: { competitionId: string; counts: Record<Audience, number> }) {
  const [audience, setAudience] = useState<Audience>(counts.accepted > 0 ? 'accepted' : 'all')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  // Made when the pop-up opens and kept until it closes, so pressing Send twice sends once.
  const [id, setId] = useState<string | null>(null)
  const [state, setState] = useState<FormState>(IDLE)
  const [pending, start] = useTransition()
  const busy = useRef(false) // a double press comes before the button is disabled

  const send = (close: () => void) => {
    if (busy.current) return
    busy.current = true
    start(async () => {
      const form = new FormData()
      for (const [k, v] of Object.entries({ competition_id: competitionId, id: id!, audience, subject, body })) form.set(k, v)
      const answer = await emailRegistered(IDLE, form).catch(
        (): FormState => ({ status: 'error', message: 'EdgeTime could not be reached. Reload the page and look at the sent messages before you try again.' }),
      )
      busy.current = false
      // Not a transition: the answer must show at once, before the list is refreshed, or people send again.
      setState(answer)
      if (answer.status === 'success') {
        setSubject('')
        setBody('')
      }
      close()
    })
  }

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        setState(IDLE)
        setId(crypto.randomUUID())
      }}
    >
      {state.message && <FormMessage tone={state.status === 'success' ? 'success' : 'error'}>{state.message}</FormMessage>}
      <fieldset>
        <legend className="text-[15px] font-semibold text-night">Send to</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {(Object.keys(AUDIENCES) as Audience[]).map((a) => (
            <label
              key={a}
              className={cn(
                'flex min-h-11 items-start gap-3 rounded-md border px-4 py-3',
                counts[a] === 0 ? 'border-border text-muted-foreground' : 'cursor-pointer',
                audience === a ? 'border-sprint-deep bg-ice' : 'border-input bg-line',
              )}
            >
              <input type="radio" name="audience" checked={audience === a} disabled={counts[a] === 0} onChange={() => setAudience(a)} className="mt-0.5 size-5 shrink-0 accent-sprint-deep" />
              <span>
                <span className="font-semibold text-night">
                  {AUDIENCES[a]} <span className="font-normal tabular-nums">({people(counts[a])})</span>
                </span>
                <span className="block text-sm text-muted-foreground">{HINTS[a]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field name="subject" label="Subject" required pattern=".*\S.*" maxLength={MEET_SUBJECT_MAX} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Report time for Saturday" />
      <div className="grid gap-1.5">
        <label htmlFor="body" className="text-[15px] font-semibold text-night">
          Message
        </label>
        <textarea
          id="body"
          required
          rows={8}
          maxLength={MEET_BODY_MAX}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-md border border-input bg-line px-3 py-2.5 text-[16px] leading-relaxed text-night transition-colors focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        />
      </div>
      <Button type="submit" disabled={pending || !subject.trim() || !body.trim()} className="justify-self-start">
        Check and send
      </Button>

      {id && (
        <Modal onClose={() => setId(null)}>
          {(close) => (
            <>
              <h2 id="ask-title" className="text-[22px] font-bold italic leading-tight">
                Send this to {people(counts[audience])}?
              </h2>
              <p className="mt-1 text-[15px] text-muted-foreground">An email can’t be taken back.</p>
              <div className="mt-4 max-h-[45dvh] overflow-y-auto rounded-md bg-ice px-4 py-3">
                <p className="break-words font-semibold">{subject}</p>
                <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed">{body.trim()}</p>
              </div>
              <Ask onClose={close}>
                <Button type="button" disabled={pending} onClick={() => send(close)}>
                  {pending ? 'Sending…' : `Send to ${people(counts[audience])}`}
                </Button>
              </Ask>
            </>
          )}
        </Modal>
      )}
    </form>
  )
}
