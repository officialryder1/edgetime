import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '@/components/site/page-heading'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { GenderText } from '@/components/ui/gender-text'
import { ATHLETE_SEX_LABEL, listName, nameColor } from '@/lib/athletes'
import { requireViewer } from '@/lib/auth/session'
import { UUID } from '@/lib/auth/validation'
import type { Database } from '@/lib/supabase/database.types'
import { cn } from '@/lib/utils'
import { decidePeople } from './actions'
import { WaitingForm } from './waiting-form'

export const metadata: Metadata = { title: 'Club members — EdgeTime' }

type Person = Database['public']['Functions']['club_people']['Returns'][number]

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  accepted: { tone: 'success', text: 'Accepted. They are now club members.' },
  declined: { tone: 'success', text: 'Declined. You can still accept them later, at the bottom of this page.' },
  removed: { tone: 'success', text: 'Removed from the club.' },
  none: { tone: 'error', text: 'Tick at least one athlete first.' },
  failed: { tone: 'error', text: 'Nothing was changed. Reload the page and try again.' },
}

/** The athletes who name this club as theirs: the club accepts or declines each one. Its org admins only. */
export default async function ClubMembersPage({ params, searchParams }: PageProps<'/organizations/[id]/members'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(`/organizations/${id}/members`)

  const [{ data: org }, { data: admin }, { data: clubs }, { data }] = await Promise.all([
    supabase.from('organizations').select('id, name, verified_at').eq('id', id).maybeSingle(),
    supabase.from('role_assignments').select('id').eq('organization_id', id).eq('user_id', user.id).eq('role', 'org_admin').limit(1),
    supabase.from('club_directory').select('name').eq('organization_id', id),
    supabase.rpc('club_people', { p_org: id }),
  ])
  if (!org || !(isPlatformAdmin || admin?.length)) notFound()

  const people = data ?? []
  const waiting = people.filter((p) => p.status === 'waiting')
  const members = people.filter((p) => p.status === 'accepted')
  const declined = people.filter((p) => p.status === 'declined')
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined
  const clubName = clubs?.[0]?.name

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}
      <PageHeading title="Club members">
        Athletes who chose {clubName ?? org.name} as their club or school. Accept the ones you know. Only admins of {org.name} see this list.
      </PageHeading>

      {!clubName ? (
        <p className="mt-8 max-w-[60ch] rounded-md bg-ice px-4 py-3">
          {org.verified_at
            ? 'This organization is not linked to a club or school on EdgeTime yet. Ask EdgeTime support to link it.'
            : 'EdgeTime checks that your club is real first. Once it is verified, the athletes who chose it appear here.'}
        </p>
      ) : (
        <>
          <section aria-labelledby="waiting" className="mt-10">
            <Heading id="waiting" count={waiting.length}>
              Waiting for you
            </Heading>
            {waiting.length === 0 ? (
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                Nobody is waiting. Athletes and coaches choose {clubName} when they fill in their details, and then appear here.
              </p>
            ) : (
              <WaitingForm organizationId={org.id}>
                {waiting.map((p) => (
                  <li key={p.value}>
                    <label className="flex cursor-pointer items-center gap-3 px-1 py-3 hover:bg-ice/60 has-[:checked]:bg-ice">
                      <input type="checkbox" name="person" value={p.value} className="size-5 shrink-0 accent-sprint-deep" />
                      <Who person={p} />
                    </label>
                  </li>
                ))}
              </WaitingForm>
            )}
          </section>

          <section aria-labelledby="members" className="mt-12">
            <Heading id="members" count={members.length}>
              Members
            </Heading>
            {members.length === 0 ? (
              <p className="mt-4 text-muted-foreground">No members yet.</p>
            ) : (
              <ul className="divide-y divide-border border-b border-border">
                {members.map((p) => (
                  <li key={p.value} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 py-3">
                    <Who person={p} />
                    <ConfirmAction
                      action={decidePeople}
                      fields={{ organization_id: org.id, person: p.value, decision: 'remove' }}
                      label="Remove"
                      question="Remove from the club?"
                      confirmLabel="Yes, remove"
                      pendingLabel="Removing…"
                      summary={listName(p.first_name, p.last_name)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {declined.length > 0 && (
            <section aria-labelledby="declined" className="mt-12">
              <Heading id="declined" count={declined.length}>
                Not in the club
              </Heading>
              <p className="mt-3 text-muted-foreground">Athletes you declined or removed.</p>
              <ul className="mt-2 divide-y divide-border border-y border-border">
                {declined.map((p) => (
                  <li key={p.value} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 py-3">
                    <Who person={p} />
                    <form action={decidePeople}>
                      <input type="hidden" name="organization_id" value={org.id} />
                      <input type="hidden" name="person" value={p.value} />
                      <Button type="submit" name="decision" value="accept" size="sm" variant="outline" aria-label={`Accept ${listName(p.first_name, p.last_name)}`}>
                        Accept
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  )
}

function Heading({ id, count, children }: { id: string; count: number; children: string }) {
  return (
    <h2 id={id} className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
      {children}
      <span className="ml-2 font-display text-[18px] font-semibold not-italic tabular-nums text-muted-foreground">{count}</span>
    </h2>
  )
}

function Who({ person: p }: { person: Person }) {
  const name = listName(p.first_name, p.last_name)
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} className="size-8 text-[13px]" />
      <Flag code={p.country_code} className="shrink-0" />
      <span className="min-w-0">
        <span className={cn('block break-words font-semibold', nameColor(p.sex))}>{name}</span>
        <span className="block text-[15px] text-muted-foreground">
          <GenderText>{ATHLETE_SEX_LABEL[p.sex]}</GenderText>, born {p.birth_year}
          {p.value.startsWith('managed:') && ', added by a coach or parent'}
        </span>
      </span>
    </span>
  )
}
