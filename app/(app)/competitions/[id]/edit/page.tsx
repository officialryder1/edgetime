import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionForm } from '@/components/competitions/competition-form'
import { PageHeading } from '@/components/site/page-heading'
import { requireViewer } from '@/lib/auth/session'
import { timeZoneOptions, utcToLocal } from '@/lib/competitions'
import { countryOptions } from '@/lib/orgs'
import { updateCompetition } from '../../actions'

export const metadata: Metadata = { title: 'Edit competition — EdgeTime' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function EditCompetitionPage({ params }: PageProps<'/competitions/[id]/edit'>) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(`/competitions/${id}/edit`)

  const [{ data: c }, { data: roles }] = await Promise.all([
    supabase
      .from('competitions')
      .select(
        'id, name, profile, level, starts_at, ends_at, entries_close_at, timezone, venue_name, city, region, country_code, about, contact_email, contact_phone, organization_id',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase.from('role_assignments').select('role, organization_id, competition_id').eq('user_id', user.id),
  ])
  if (!c) notFound()

  const canManage =
    isPlatformAdmin ||
    (roles ?? []).some(
      (r) =>
        (r.role === 'org_admin' && r.organization_id === c.organization_id) ||
        (r.role === 'competition_manager' && r.competition_id === c.id),
    )

  const start = utcToLocal(c.starts_at, c.timezone)
  const end = utcToLocal(c.ends_at, c.timezone)
  const close = c.entries_close_at ? utcToLocal(c.entries_close_at, c.timezone) : null

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="mb-4 text-[15px]">
        <Link href={`/competitions/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {c.name}
        </Link>
      </p>
      <PageHeading title="Edit details" />

      <div className="mt-10">
        {canManage ? (
          <CompetitionForm
            action={updateCompetition}
            hidden={{ id: c.id }}
            initial={{
              profile: c.profile,
              name: c.name,
              level: c.level,
              startDate: start.date,
              startTime: start.time,
              endDate: end.date,
              endTime: end.time,
              closeDate: close?.date ?? '',
              closeTime: close?.time ?? '',
              timezone: c.timezone,
              venue: c.venue_name ?? '',
              city: c.city ?? '',
              region: c.region ?? '',
              country: c.country_code,
              about: c.about ?? '',
              contactEmail: c.contact_email ?? '',
              contactPhone: c.contact_phone ?? '',
            }}
            countries={countryOptions()}
            timeZones={timeZoneOptions()}
            withDetails
            submitLabel="Save changes"
            pendingLabel="Saving…"
          />
        ) : (
          <p className="max-w-[60ch] text-muted-foreground">
            Only the organization’s admins and this competition’s managers can edit it.
          </p>
        )}
      </div>
    </main>
  )
}
