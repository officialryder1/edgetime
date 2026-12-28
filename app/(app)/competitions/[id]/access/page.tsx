import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { requireViewer } from '@/lib/auth/session'
import { loadCompetition } from '@/lib/competition-access'
import { COMPETITION_ROLE_INFO, EVENT_KINDS, eventKind, isCompetitionRole, officialLabel, takesEvents } from '@/lib/competition-roles'
import { compareEvents, eventFor } from '@/lib/events'
import { emailConfigured } from '@/lib/email'
import { formatDate } from '@/lib/format'
import { cancelCompetitionInvitation, removeCompetitionAccess } from '../../access-actions'
import { GenderText } from '@/components/ui/gender-text'
import { InviteForm } from './invite-form'
import { RoleEvents } from './role-events'

export const metadata: Metadata = { title: 'Access — EdgeTime' }

/** Server render time is the reference; the database enforces expiry on accept regardless. */
function hasExpired(iso: string) {
  return new Date(iso).getTime() < Date.now()
}

const NOT_DONE: Record<string, string> = {
  'not-removed': 'Not removed: that person still has access. Check the list and try again.',
  'not-cancelled': 'Not cancelled. The invitation may have been used already, so check the lists and try again.',
}

const H2 = 'border-b-2 border-sprint pb-2 text-[22px] font-bold italic'
const ROW = 'grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[1fr_12rem_auto]'

export default async function AccessPage({ params, searchParams }: PageProps<'/competitions/[id]/access'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff, grantable } = await loadCompetition(id, `/competitions/${id}/access`)
  if (!canManage) notFound()
  const { user } = await requireViewer(`/competitions/${id}/access`)

  const [{ data: rows }, { data: invites }, { data: eventRows }] = await Promise.all([
    supabase
      .from('role_assignments')
      .select('id, role, user_id, created_at, event_ids, event_groups, profiles!role_assignments_user_id_fkey(full_name)')
      .eq('competition_id', c.id)
      .order('created_at'),
    supabase
      .from('invitations')
      .select('id, email, role, event_ids, event_groups, expires_at')
      .eq('competition_id', c.id)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
    supabase.from('competition_events').select('id, sex, age_groups(name, sort_order), event_definitions(name, category, sort_order)').eq('competition_id', c.id),
  ])
  const events = [...(eventRows ?? [])]
    .sort(compareEvents)
    .flatMap((e) => (e.event_definitions ? [{ id: e.id, kind: eventKind(e.event_definitions.category), label: `${e.event_definitions.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}` }] : []))
  type Scope = { role: string; event_ids: string[] | null; event_groups: string[] | null }
  const picked = (r: Scope) => events.filter((e) => r.event_ids?.includes(e.id))
  const eventsText = (r: Scope) =>
    !r.event_ids && !r.event_groups
      ? 'Every event'
      : [...EVENT_KINDS.filter((k) => r.event_groups?.includes(k.value)).map((k) => `Every ${k.value} event`), ...picked(r).map((e) => e.label)].join('; ') || 'No events left in this meet'
  const labelOf = (r: Scope) =>
    r.role === 'results_official' ? officialLabel([...(r.event_groups ?? []), ...picked(r).map((e) => e.kind)]) : COMPETITION_ROLE_INFO[r.role as keyof typeof COMPETITION_ROLE_INFO].label
  const people = (rows ?? []).filter((r) => isCompetitionRole(r.role))
  const open = (invites ?? []).filter((i) => isCompetitionRole(i.role))
  const emailEnabled = emailConfigured()

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="access" staff={isStaff} manage={canManage} />
      {typeof query.notice === 'string' && query.notice in NOT_DONE && (
        <div className="mt-8">
          <FormMessage tone="error">{NOT_DONE[query.notice]}</FormMessage>
          <ForgetNotice />
        </div>
      )}

      <section aria-labelledby="people" className="mt-10">
        <h2 id="people" className={H2}>
          People with access
        </h2>
        <p className="mt-3 max-w-[60ch] text-muted-foreground">
          Everyone here sees this competition only. {org.name}’s admins always have full access.
        </p>
        {people.length === 0 ? (
          <p className="mt-4 text-muted-foreground">Nobody has been given access yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {people.map((p) => {
              const info = COMPETITION_ROLE_INFO[p.role as keyof typeof COMPETITION_ROLE_INFO]
              const label = labelOf(p)
              const name = p.profiles?.full_name || 'Name not set'
              return (
                <li key={p.id} className={ROW}>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {name}
                      {p.user_id === user.id && <span className="font-normal text-muted-foreground"> (you)</span>}
                    </span>
                    <span className="block text-[15px] text-muted-foreground sm:hidden">{label}</span>
                    {takesEvents(p.role) && (
                      <span className="block text-[15px] text-night">
                        <GenderText>{eventsText(p)}</GenderText>
                      </span>
                    )}
                  </span>
                  <span className="hidden sm:block">
                    <span className="block font-semibold text-night">{label}</span>
                    <span className="block text-[15px] text-muted-foreground">{info.does}</span>
                  </span>
                  <span className="justify-self-end">
                    {(grantable as string[]).includes(p.role) && (
                      <ConfirmAction
                        action={removeCompetitionAccess}
                        fields={{ id: p.id, competition_id: c.id }}
                        label="Remove"
                        question="Remove?"
                        confirmLabel="Yes, remove"
                        pendingLabel="Removing…"
                        summary={`${name}, ${label.toLowerCase()}`}
                      />
                    )}
                  </span>
                  {takesEvents(p.role) && (grantable as string[]).includes(p.role) && (
                    <RoleEvents id={p.id} competitionId={c.id} name={name} events={events} current={p.event_ids} groups={p.event_groups} byKind={p.role === 'results_official'} />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {open.length > 0 && (
        <section aria-labelledby="open" className="mt-12">
          <h2 id="open" className={H2}>
            Open invitations
          </h2>
          <ul className="mt-2 divide-y divide-border border-b border-border">
            {open.map((i) => {
              const expired = hasExpired(i.expires_at)
              return (
                <li key={i.id} className={ROW}>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{i.email}</span>
                    <span className="block text-[15px] text-muted-foreground">{labelOf(i)}</span>
                    {takesEvents(i.role) && (
                      <span className="block text-[15px] text-night">
                        <GenderText>{eventsText(i)}</GenderText>
                      </span>
                    )}
                  </span>
                  <span
                    className={`hidden font-display text-[15px] tabular-nums sm:block ${expired ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}
                  >
                    {expired ? 'expired' : `until ${formatDate(i.expires_at)}`}
                  </span>
                  <span className="justify-self-end">
                    {(grantable as string[]).includes(i.role) && (
                      <ConfirmAction
                        action={cancelCompetitionInvitation}
                        fields={{ id: i.id, competition_id: c.id }}
                        label={expired ? 'Clear' : 'Cancel'}
                        question={expired ? 'Clear?' : 'Cancel invite?'}
                        confirmLabel={expired ? 'Yes, clear' : 'Yes, cancel'}
                        pendingLabel="Cancelling…"
                        summary={`invitation for ${i.email}`}
                      />
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-[15px] text-muted-foreground">
            Lost a link? Invite the same email again: the new link replaces the old one.
          </p>
        </section>
      )}

      <section aria-labelledby="invite" className="mt-12">
        <h2 id="invite" className={H2}>
          Invite someone
        </h2>
        <p className="mb-6 mt-3 max-w-[60ch] text-muted-foreground">
          {emailEnabled
            ? 'We email them a private link, which you can also share by WhatsApp or text. '
            : 'Create a private link and send it to them by WhatsApp, email or text. '}
          They get access when they open it, signed in with the email you enter here.
        </p>
        {grantable.length > 0 ? (
          <InviteForm competitionId={c.id} competitionName={c.name} roles={grantable} emailEnabled={emailEnabled} events={events} />
        ) : (
          <p className="text-muted-foreground">You cannot invite people to this competition.</p>
        )}
      </section>
    </main>
  )
}
