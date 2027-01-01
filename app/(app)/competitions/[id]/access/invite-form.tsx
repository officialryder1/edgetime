'use client'

import { Check, Copy, Mail, MessageCircle } from 'lucide-react'
import { useActionState, useEffect, useRef, useState } from 'react'
import { EventPicker, type PickEvent } from '@/components/competitions/event-picker'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { categoriesOf, COMPETITION_ROLE_INFO, takesEvents, type CompetitionRole } from '@/lib/competition-roles'
import { inviteToCompetition } from '../../access-actions'
import { OfficialEvents } from './official-events'

export function InviteForm({
  competitionId,
  competitionName,
  roles,
  emailEnabled,
  events,
  athletics,
}: {
  competitionId: string
  competitionName: string
  roles: CompetitionRole[]
  events: PickEvent[]
  /** Officials by category (track, jump, throw) only in athletics. */
  athletics: boolean
  emailEnabled: boolean
}) {
  const [state, action, pending] = useActionState(inviteToCompetition, IDLE)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const link = state.status === 'success' ? state.values?.link : undefined

  if (link && link !== dismissed) {
    return (
      <InviteLink
        link={link}
        email={state.values?.email ?? ''}
        label={(state.values?.label ?? '').toLowerCase()}
        emailed={state.values?.emailed ?? 'no'}
        competitionName={competitionName}
        onAnother={() => setDismissed(link)}
      />
    )
  }

  // Remounting from the returned values keeps the inputs after an error and starts clean for the next invite.
  return (
    <InviteFields
      key={JSON.stringify(state)}
      state={link ? IDLE : state}
      action={action}
      pending={pending}
      competitionId={competitionId}
      roles={roles}
      focusEmail={Boolean(link)}
      emailEnabled={emailEnabled}
      events={events}
      athletics={athletics}
    />
  )
}

function InviteFields({
  state,
  action,
  pending,
  competitionId,
  roles,
  focusEmail,
  emailEnabled,
  events,
  athletics,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  competitionId: string
  roles: CompetitionRole[]
  focusEmail: boolean
  emailEnabled: boolean
  events: PickEvent[]
  /** Officials by category (track, jump, throw) only in athletics. */
  athletics: boolean
}) {
  const values = state.values ?? {}
  const [role, setRole] = useState<string>(values.role || roles.at(-1) || '')
  const picked = values.events === undefined ? null : values.events.split(',')
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (focusEmail) emailRef.current?.focus()
  }, [focusEmail])

  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}

      <Field
        ref={emailRef}
        name="email"
        label="Their email"
        type="email"
        autoComplete="off"
        required
        defaultValue={values.email}
        error={state.fieldErrors?.email}
      />

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[15px] font-semibold text-night">What can they do?</legend>
        {roles.map((r) => {
          const categories = athletics ? categoriesOf(r) : null
          const chosen = categories?.find((c) => c.value === values.kind)
          return (
            <div key={r}>
              <label
                className="flex min-h-11 cursor-pointer items-start gap-3 border-l-[3px] border-border py-2 pl-4 has-[:checked]:border-sprint has-[:checked]:bg-ice/60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sprint-deep"
              >
                <input
                  type="radio"
                  name="role"
                  value={r}
                  checked={role === r}
                  onChange={() => setRole(r)}
                  className="mt-1 size-4 shrink-0 accent-sprint-deep"
                />
                <span className="min-w-0">
                  <span className="block font-semibold text-night">{COMPETITION_ROLE_INFO[r].label}</span>
                  <span className="block text-[15px] text-muted-foreground">{COMPETITION_ROLE_INFO[r].does}</span>
                </span>
              </label>
              {role === r && takesEvents(r) && (
                <div className="border-l-[3px] border-sprint py-3 pl-4">
                  {categories ? (
                    <OfficialEvents events={events} categories={categories} start={chosen?.value} current={picked} groups={picked || !chosen ? null : [...chosen.kinds]} error={state.fieldErrors?.events} />
                  ) : (
                    <EventPicker events={events} initial={picked} error={state.fieldErrors?.events} />
                  )}
                </div>
              )}
            </div>
          )
        })}
        {state.fieldErrors?.role && <p className="text-[15px] font-medium text-destructive">{state.fieldErrors.role}</p>}
      </fieldset>

      <Button type="submit" disabled={pending} className="sm:justify-self-start">
        {emailEnabled ? (pending ? 'Sending…' : 'Send invitation') : pending ? 'Creating link…' : 'Create invite link'}
      </Button>
    </form>
  )
}

function InviteLink({
  link,
  email,
  label,
  emailed,
  competitionName,
  onAnother,
}: {
  link: string
  email: string
  label: string
  emailed: string
  competitionName: string
  onAnother: () => void
}) {
  const [copied, setCopied] = useState(false)
  const message = `You're invited to ${competitionName} on EdgeTime as ${label}. Open this link to accept: ${link}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Clipboard blocked: the link is selectable in the field.
    }
  }

  return (
    <div className="grid gap-4 border-l-[3px] border-sprint-deep bg-ice/60 px-5 py-5">
      <div>
        <p className="font-semibold text-night">
          {emailed === 'yes' ? `Invitation emailed to ${email}, as ${label}` : `Invite link for ${email}, as ${label}`}
        </p>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {emailed === 'yes'
            ? 'You can also share the link below on WhatsApp, in case the email lands in spam. '
            : emailed === 'failed'
              ? 'The email could not be sent, so send the link to them yourself. '
              : 'Send it to them yourself. '}
          It works once, for 14 days, and only when they sign in with {email}. We show it only now, so copy or share it
          before you leave this page.
        </p>
      </div>

      <div className="flex gap-2">
        <label htmlFor="invite-link" className="sr-only">
          Invite link
        </label>
        <input
          id="invite-link"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 min-w-0 flex-1 rounded-md border border-input bg-line px-3 text-[15px] text-night"
        />
        <Button type="button" variant="outline" onClick={copy} className="shrink-0 bg-line">
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? 'Link copied' : ''}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button asChild>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" />
            Share on WhatsApp
          </a>
        </Button>
        <Button asChild variant="outline" className="bg-line">
          <a
            href={`mailto:${email}?subject=${encodeURIComponent(`${competitionName} on EdgeTime`)}&body=${encodeURIComponent(message)}`}
          >
            <Mail aria-hidden="true" />
            Email it
          </a>
        </Button>
        <Button type="button" variant="link" onClick={onAnother} className="px-0">
          Invite someone else
        </Button>
      </div>
    </div>
  )
}
