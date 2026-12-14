import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionStatusLabel } from '@/components/competitions/competition-status'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { requireViewer } from '@/lib/auth/session'
import {
  formatCompetitionDay,
  formatCompetitionTime,
  LEVEL_LABEL,
  PROFILE_LABEL,
  zoneName,
} from '@/lib/competitions'
import { formatDate } from '@/lib/format'
import { countryName } from '@/lib/orgs'
import { changeCompetitionStatus, deleteCompetition } from '../actions'

export const metadata: Metadata = { title: 'Competition — EdgeTime' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  created: { tone: 'success', text: 'Competition created as a draft.' },
  saved: { tone: 'success', text: 'Changes saved.' },
  published: { tone: 'success', text: 'Published. Anyone can now find this competition on EdgeTime.' },
  unpublished: { tone: 'success', text: 'Moved back to draft. Only your organization can see it now.' },
  cancelled: { tone: 'success', text: 'Marked as cancelled. It stays listed so people know it is not going ahead.' },
  restored: { tone: 'success', text: 'Restored as a draft.' },
  'not-verified': { tone: 'error', text: 'This organization has not been verified yet, so the competition cannot be published.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission, or the competition has changed.' },
}

export default async function CompetitionPage({ params, searchParams }: PageProps<'/competitions/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(`/competitions/${id}`)

  const { data: c } = await supabase
    .from('competitions')
    .select(
      'id, name, profile, level, status, starts_at, ends_at, timezone, venue_name, city, region, country_code, about, contact_email, contact_phone, published_at, updated_at, organization_id, organizations(id, name, verified_at)',
    )
    .eq('id', id)
    .maybeSingle()
  if (!c || !c.organizations) notFound()
  const org = c.organizations

  const { data: roles } = await supabase
    .from('role_assignments')
    .select('role, organization_id, competition_id')
    .eq('user_id', user.id)
  const isOrgAdmin = (roles ?? []).some((r) => r.role === 'org_admin' && r.organization_id === org.id)
  const canDelete = isPlatformAdmin || isOrgAdmin
  const canManage =
    canDelete || (roles ?? []).some((r) => r.role === 'competition_manager' && r.competition_id === c.id)

  const tz = c.timezone
  const sameDay = formatCompetitionDay(c.starts_at, tz) === formatCompetitionDay(c.ends_at, tz)
  const when = sameDay
    ? `${formatCompetitionDay(c.starts_at, tz)}, ${formatCompetitionTime(c.starts_at, tz)} to ${formatCompetitionTime(c.ends_at, tz)}`
    : `${formatCompetitionDay(c.starts_at, tz)}, ${formatCompetitionTime(c.starts_at, tz)} to ${formatCompetitionDay(c.ends_at, tz)}, ${formatCompetitionTime(c.ends_at, tz)}`
  const where = [c.venue_name, c.city, c.region, countryName(c.country_code)].filter(Boolean).join(', ')
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}

      <PageHeading
        title={c.name}
        aside={
          canManage ? (
            <Button asChild variant="outline">
              <Link href={`/competitions/${c.id}/edit`}>Edit details</Link>
            </Button>
          ) : undefined
        }
      />

      <div className="mt-8 grid gap-x-10 gap-y-5 border-y border-border py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="grid gap-1">
          <CompetitionStatusLabel status={c.status} className="text-[17px]" />
          <p className="max-w-[60ch] text-[15px] text-muted-foreground">
            {c.status === 'draft' &&
              (org.verified_at
                ? `Only people in ${org.name} can see it. Publish it when the details are right.`
                : `Only people in ${org.name} can see it. Publishing opens once EdgeTime has verified ${org.name}.`)}
            {c.status === 'published' && `Anyone can find it on EdgeTime. Published ${formatDate(c.published_at ?? c.updated_at)}.`}
            {c.status === 'cancelled' && 'It is not going ahead. It stays listed so athletes and coaches know.'}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {c.status === 'draft' && org.verified_at && <StatusButton id={c.id} change="publish" label="Publish" primary />}
            {c.status === 'published' && (
              <>
                <StatusButton id={c.id} change="unpublish" label="Move back to draft" />
                <ConfirmAction
                  action={changeCompetitionStatus}
                  fields={{ id: c.id, change: 'cancel' }}
                  label="Cancel competition"
                  question="Cancel it?"
                  confirmLabel="Yes, cancel"
                  pendingLabel="Cancelling…"
                  summary={c.name}
                />
              </>
            )}
            {c.status === 'cancelled' && <StatusButton id={c.id} change="restore" label="Restore as draft" />}
          </div>
        )}
      </div>

      <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
        <Fact label="When">
          {when}
          <span className="block text-[15px] font-normal text-muted-foreground">{zoneName(tz)}</span>
        </Fact>
        <Fact label="Where">{where}</Fact>
        <Fact label="Kind">{PROFILE_LABEL[c.profile]}</Fact>
        <Fact label="Level">{LEVEL_LABEL[c.level]}</Fact>
        {(c.contact_email || c.contact_phone) && (
          <Fact label="Contact">
            {c.contact_email && (
              <a href={`mailto:${c.contact_email}`} className="block text-sprint-deep underline-offset-4 hover:underline">
                {c.contact_email}
              </a>
            )}
            {c.contact_phone && (
              <a href={`tel:${c.contact_phone.replace(/[^+\d]/g, '')}`} className="block text-sprint-deep underline-offset-4 hover:underline">
                {c.contact_phone}
              </a>
            )}
          </Fact>
        )}
      </dl>

      {c.about && (
        <section aria-labelledby="about" className="mt-12">
          <h2 id="about" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            About
          </h2>
          <p className="mt-4 max-w-[68ch] whitespace-pre-line leading-relaxed">{c.about}</p>
        </section>
      )}

      {canManage && (
        <section aria-labelledby="next" className="mt-12">
          <h2 id="next" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Setting it up
          </h2>
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            Events and the schedule come next on EdgeTime, followed by entries, bib numbers, start lists and results. They
            will appear here as each one opens.
          </p>
        </section>
      )}

      {canDelete && c.status === 'draft' && (
        <div className="mt-16 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-6">
          <p className="text-[15px] text-muted-foreground">Created this by mistake? Drafts can be deleted.</p>
          <ConfirmAction
            action={deleteCompetition}
            fields={{ id: c.id }}
            label="Delete draft"
            question="Delete for good?"
            confirmLabel="Yes, delete"
            pendingLabel="Deleting…"
            summary={c.name}
          />
        </div>
      )}
    </main>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold text-night">{children}</dd>
    </div>
  )
}

function StatusButton({ id, change, label, primary = false }: { id: string; change: string; label: string; primary?: boolean }) {
  return (
    <form action={changeCompetitionStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="change" value={change} />
      <Button type="submit" size="sm" variant={primary ? 'default' : 'outline'}>
        {label}
      </Button>
    </form>
  )
}
