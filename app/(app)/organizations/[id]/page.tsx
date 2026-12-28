import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { CompetitionList, type CompetitionListItem } from '@/components/competitions/competition-list'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { VerificationStatus } from '@/components/site/verification-status'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { requireViewer } from '@/lib/auth/session'
import { loadConsole } from '@/lib/console'
import { emailConfigured } from '@/lib/email'
import { formatDate } from '@/lib/format'
import { countryName, ORG_KIND_LABEL, ROLE_LABELS } from '@/lib/orgs'
import { cancelInvitation, removeMember } from './actions'
import { InviteForm } from './invite-form'
import { UUID } from '@/lib/auth/validation'

export const metadata: Metadata = { title: 'Organization — EdgeTime' }

/** Server render time is the reference; the database enforces expiry on accept regardless. */
function hasExpired(iso: string) {
  return new Date(iso).getTime() < Date.now()
}

const NOT_DONE: Record<string, string> = {
  'last-admin': 'Not removed: an organization always keeps at least one admin.',
  'not-removed': 'Not removed: that person still has their role. Check the list and try again.',
  'not-cancelled': 'Not cancelled. The invitation may have been used already, so check the lists and try again.',
}

/** Upcoming (not yet finished) soonest first; past ones most recent first. */
function splitByDate(items: CompetitionListItem[]) {
  const now = Date.now()
  const upcoming = items.filter((c) => new Date(c.ends_at).getTime() >= now)
  const past = items.filter((c) => new Date(c.ends_at).getTime() < now).reverse()
  return { upcoming, past }
}

export default async function OrganizationPage({ params, searchParams }: PageProps<'/organizations/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()

  const { supabase, user, isPlatformAdmin } = await requireViewer(`/organizations/${id}`)

  // RLS decides visibility: verified organizations, ones you belong to, or all for platform admins.
  const [{ data: org }, { data: members }, { data: competitions }] = await Promise.all([
    supabase
      .from('organizations')
      .select('id, name, kind, country_code, region, verified_at, created_at')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('role_assignments')
      .select('id, role, user_id, created_at, profiles!role_assignments_user_id_fkey(full_name)')
      .eq('organization_id', id)
      .order('created_at'),
    // Members see drafts too; others see only what is public (RLS).
    supabase
      .from('competitions')
      .select('id, name, status, starts_at, ends_at, timezone, venue_name, city, country_code, banner_path')
      .eq('organization_id', id)
      .order('starts_at'),
  ])
  if (!org) notFound()

  const canManage =
    isPlatformAdmin || (members ?? []).some((m) => m.user_id === user.id && m.role === 'org_admin')
  const adminCount = (members ?? []).filter((m) => m.role === 'org_admin').length

  // Open invitations (not used, not cancelled); RLS returns none to anyone who cannot manage.
  const { data: invites } = canManage
    ? await supabase
        .from('invitations')
        .select('id, email, role, expires_at')
        .eq('organization_id', id)
        .is('accepted_at', null)
        .is('revoked_at', null)
        .order('created_at', { ascending: false })
    : { data: [] }

  const { upcoming, past } = splitByDate(competitions ?? [])
  const isClub = org.kind === 'club' || org.kind === 'school' || org.kind === 'university'
  const waiting = (await loadConsole()).organizations.find((o) => o.id === org.id)?.clubWaiting ?? 0

  const facts = [
    { label: 'Type', value: ORG_KIND_LABEL[org.kind] },
    { label: 'Country', value: countryName(org.country_code) },
    ...(org.region ? [{ label: 'State or region', value: org.region }] : []),
    { label: 'Registered', value: formatDate(org.created_at) },
  ]

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
        {query.notice === 'joined' && (
          <div className="mb-8">
            <FormMessage tone="success">Welcome to {org.name}. You’ve accepted the invitation.</FormMessage>
          </div>
        )}
        {query.notice === 'competition-deleted' && (
          <div className="mb-8">
            <FormMessage tone="success">The draft competition was deleted.</FormMessage>
          </div>
        )}
        {typeof query.notice === 'string' && query.notice in NOT_DONE && (
          <div className="mb-8">
            <FormMessage tone="error">{NOT_DONE[query.notice]}</FormMessage>
            <ForgetNotice />
          </div>
        )}
        {query.notice === 'registered' && (
          <div className="mb-8">
            <FormMessage tone="success">
              {org.name} is registered and you are its admin. We’ll verify it shortly; until then it is visible only to
              you and EdgeTime admins.
            </FormMessage>
          </div>
        )}

        <PageHeading title={org.name} aside={<VerificationStatus verifiedAt={org.verified_at} />} />

        <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-4 border-y border-border py-5 sm:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-sm font-medium text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 truncate font-semibold text-night">{f.value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="competitions" className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-2 border-sprint pb-2">
            <h2 id="competitions" className="text-[22px] font-bold italic">
              Competitions
            </h2>
            {canManage && (
              <Button asChild size="sm" className="mb-1">
                <Link href={`/organizations/${org.id}/competitions/new`}>Create a competition</Link>
              </Button>
            )}
          </div>
          {upcoming.length === 0 && past.length === 0 ? (
            <p className="mt-4 max-w-[60ch] text-muted-foreground">
              {canManage
                ? 'No competitions yet. Create one with its date and venue; events, entries and results follow from there.'
                : `${org.name} has no public competitions yet.`}
            </p>
          ) : (
            <div className="mt-5 grid gap-10">
              {upcoming.length > 0 ? (
                <CompetitionList items={upcoming} />
              ) : (
                <p className="text-muted-foreground">Nothing coming up.</p>
              )}
              {past.length > 0 && (
                <div>
                  <h3 className="mb-3 text-[18px] font-bold italic text-night">Past</h3>
                  <CompetitionList items={past} />
                </div>
              )}
            </div>
          )}
        </section>

        {canManage && (
          <section aria-labelledby="registry" className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-2 border-sprint pb-2">
              <h2 id="registry" className="text-[22px] font-bold italic">
                Athletes and clubs
              </h2>
              <Button asChild size="sm" variant="outline" className="mb-1">
                <Link href={`/organizations/${org.id}/athletes`}>Open the athlete list</Link>
              </Button>
            </div>
            <p className="mt-4 max-w-[60ch] text-muted-foreground">
              Keep the athletes you enter in competitions here, with their club and date of birth. Only the people who
              run {org.name}’s competitions can see it.
            </p>
          </section>
        )}

        {canManage && isClub && (
          <section aria-labelledby="club-members" className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-2 border-sprint pb-2">
              <h2 id="club-members" className="text-[22px] font-bold italic">
                Club members
              </h2>
              <Button asChild size="sm" variant={waiting ? 'default' : 'outline'} className="mb-1">
                <Link href={`/organizations/${org.id}/members`}>{waiting ? `Answer ${waiting} waiting` : 'Open club members'}</Link>
              </Button>
            </div>
            <p className="mt-4 max-w-[60ch] text-muted-foreground">
              Athletes who chose {org.name} as their club or school wait here for you to accept them.
            </p>
          </section>
        )}

        <section aria-labelledby="people" className="mt-12">
          <h2 id="people" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            People
          </h2>
          {members && members.length > 0 ? (
            <ul className="divide-y divide-border border-b border-border">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[1fr_13rem_8rem_auto]"
                >
                  <span className="min-w-0 truncate font-semibold">
                    {m.profiles?.full_name || 'Name not set'}
                    {m.user_id === user.id && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </span>
                  <span className="text-muted-foreground">{ROLE_LABELS[m.role]}</span>
                  <span className="font-display text-[15px] tabular-nums text-muted-foreground sm:text-right">
                    since {formatDate(m.created_at)}
                  </span>
                  <span className="justify-self-start sm:justify-self-end">
                    {canManage && !(m.role === 'org_admin' && adminCount <= 1) ? (
                      <ConfirmAction
                        action={removeMember}
                        fields={{ id: m.id, organization_id: org.id }}
                        label="Remove"
                        question="Remove?"
                        confirmLabel="Yes, remove"
                        pendingLabel="Removing…"
                        summary={`${m.profiles?.full_name || 'this person'}, ${ROLE_LABELS[m.role].toLowerCase()}`}
                      />
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted-foreground">Only organization admins can see who belongs to this organization.</p>
          )}
          {canManage && adminCount <= 1 && (
            <p className="mt-4 max-w-[60ch] text-[15px] text-muted-foreground">
              An organization always keeps at least one admin. Invite another admin before you can remove the last one.
            </p>
          )}
        </section>

        {canManage && (
          <section aria-labelledby="invite" className="mt-12">
            <h2 id="invite" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
              Invite someone
            </h2>
            <p className="mb-6 mt-3 max-w-[60ch] text-muted-foreground">
              {emailConfigured()
                ? 'We email them a private link, which you can also share by WhatsApp or text. They join when they open it, signed in with the email you enter here.'
                : 'Create a private link and send it to them by WhatsApp, email or text. They join when they open it, signed in with the email you enter here.'}
            </p>
            <InviteForm organizationId={org.id} organizationName={org.name} emailEnabled={emailConfigured()} />

            {invites && invites.length > 0 && (
              <>
                <h3 className="mt-10 text-[18px] font-bold italic text-night">Waiting to be accepted</h3>
                <ul className="mt-2 divide-y divide-border border-y border-border">
                  {invites.map((inv) => {
                    const expired = hasExpired(inv.expires_at)
                    return (
                      <li
                        key={inv.id}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[1fr_13rem_8rem_auto]"
                      >
                        <span className="min-w-0 truncate font-semibold">{inv.email}</span>
                        <span className="text-muted-foreground">{ROLE_LABELS[inv.role]}</span>
                        <span
                          className={`font-display text-[15px] tabular-nums sm:text-right ${expired ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}
                        >
                          {expired ? 'expired' : `until ${formatDate(inv.expires_at)}`}
                        </span>
                        <span className="justify-self-start sm:justify-self-end">
                          <ConfirmAction
                            action={cancelInvitation}
                            fields={{ id: inv.id, organization_id: org.id }}
                            label={expired ? 'Clear' : 'Cancel'}
                            question={expired ? 'Clear?' : 'Cancel invite?'}
                            confirmLabel={expired ? 'Yes, clear' : 'Yes, cancel'}
                            pendingLabel="Cancelling…"
                            summary={`invitation for ${inv.email}`}
                          />
                        </span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-3 text-[15px] text-muted-foreground">
                  Lost a link? Invite the same email again: the new link replaces the old one.
                </p>
              </>
            )}
          </section>
        )}
    </main>
  )
}
