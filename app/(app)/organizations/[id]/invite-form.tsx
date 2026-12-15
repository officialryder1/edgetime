'use client'

import { Check, Copy, Mail, MessageCircle } from 'lucide-react'
import { useActionState, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { ORG_ROLES, ROLE_LABELS, type AppRole } from '@/lib/orgs'
import { createInvitation } from './actions'

const ROLE_HINT: Partial<Record<AppRole, string>> = {
  org_admin: 'Can invite and remove people, and will manage competitions.',
  club_manager: 'Manages the club’s athletes and their entries.',
  school_manager: 'Manages the school’s athletes and their entries.',
  coach: 'Enters and follows their own athletes.',
}

export function InviteForm({
  organizationId,
  organizationName,
  emailEnabled,
}: {
  organizationId: string
  organizationName: string
  emailEnabled: boolean
}) {
  const [state, action, pending] = useActionState(createInvitation, IDLE)
  // The link last shown; once dismissed, the form comes back empty for the next person.
  const [dismissed, setDismissed] = useState<string | null>(null)
  const link = state.status === 'success' ? state.values?.link : undefined

  if (link && link !== dismissed) {
    return (
      <InviteLink
        link={link}
        email={state.values?.email ?? ''}
        role={state.values?.role as AppRole}
        emailed={state.values?.emailed ?? 'no'}
        organizationName={organizationName}
        onAnother={() => setDismissed(link)}
      />
    )
  }

  // React clears a form after each action; remounting from the returned values keeps the
  // inputs after an error and starts clean for the next invite.
  return (
    <InviteFields
      key={JSON.stringify(state)}
      state={link ? IDLE : state}
      action={action}
      pending={pending}
      organizationId={organizationId}
      focusEmail={Boolean(link)}
      emailEnabled={emailEnabled}
    />
  )
}

function InviteFields({
  state,
  action,
  pending,
  organizationId,
  focusEmail,
  emailEnabled,
}: {
  state: FormState
  action: (form: FormData) => void
  pending: boolean
  organizationId: string
  focusEmail: boolean
  emailEnabled: boolean
}) {
  const values = state.values ?? {}
  const [role, setRole] = useState<string>(values.role || 'coach')
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (focusEmail) emailRef.current?.focus()
  }, [focusEmail])

  return (
    <form action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="organization_id" value={organizationId} />
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}

      <div className="grid gap-5 sm:grid-cols-[1fr_15rem] sm:items-start">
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
        <div className="grid gap-1.5">
          <label htmlFor="invite-role" className="text-[15px] font-semibold text-night">
            Role
          </label>
          <Select id="invite-role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
            {ORG_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <p className="-mt-2 text-[15px] text-muted-foreground">{ROLE_HINT[role as AppRole]}</p>

      <Button type="submit" disabled={pending} className="sm:justify-self-start">
        {emailEnabled ? (pending ? 'Sending…' : 'Send invitation') : pending ? 'Creating link…' : 'Create invite link'}
      </Button>
    </form>
  )
}

function InviteLink({
  link,
  email,
  role,
  emailed,
  organizationName,
  onAnother,
}: {
  link: string
  email: string
  role: AppRole
  emailed: string
  organizationName: string
  onAnother: () => void
}) {
  const [copied, setCopied] = useState(false)
  const message = `You're invited to join ${organizationName} on EdgeTime as ${ROLE_LABELS[role].toLowerCase()}. Open this link to accept: ${link}`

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
          {emailed === 'yes'
            ? `Invitation emailed to ${email}, as ${ROLE_LABELS[role].toLowerCase()}`
            : `Invite link for ${email}, as ${ROLE_LABELS[role].toLowerCase()}`}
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
            href={`mailto:${email}?subject=${encodeURIComponent(`Join ${organizationName} on EdgeTime`)}&body=${encodeURIComponent(message)}`}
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
