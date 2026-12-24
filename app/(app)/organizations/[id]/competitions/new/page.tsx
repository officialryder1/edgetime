import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createCompetition } from '@/app/(app)/competitions/actions'
import { CompetitionForm } from '@/components/competitions/competition-form'
import { PageHeading } from '@/components/site/page-heading'
import { requireViewer } from '@/lib/auth/session'
import { COMPETITION_COLUMNS, competitionInput, timeZoneOptions } from '@/lib/competitions'
import { countryOptions } from '@/lib/orgs'
import { UUID } from '@/lib/auth/validation'

export const metadata: Metadata = { title: 'Create a competition — EdgeTime' }

export default async function NewCompetitionPage({ params, searchParams }: PageProps<'/organizations/[id]/competitions/new'>) {
  const [{ id }, { from }] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(`/organizations/${id}/competitions/new`)

  const [{ data: org }, { data: adminRole }] = await Promise.all([
    supabase.from('organizations').select('id, name, country_code, region, verified_at').eq('id', id).maybeSingle(),
    supabase
      .from('role_assignments')
      .select('id')
      .eq('user_id', user.id)
      .eq('organization_id', id)
      .eq('role', 'org_admin')
      .maybeSingle(),
  ])
  if (!org) notFound()
  const canCreate = isPlatformAdmin || Boolean(adminRole)

  // "Use as template" on another meet's Details page: its answers, without its days.
  const { data: template } =
    canCreate && typeof from === 'string' && UUID.test(from)
      ? await supabase.from('competitions').select(COMPETITION_COLUMNS).eq('id', from).eq('organization_id', id).maybeSingle()
      : { data: null }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      <PageHeading title="Create a competition">
        {template
          ? `Started from ${template.name}. Its answers are filled in below; give the new meet its own name and days. Its events, age groups and schedule come along too, but no athletes or results.`
          : 'Start with what it is, when and where. You add events, the schedule and entries once it exists.'}
      </PageHeading>

      <div className="mt-10">
        {canCreate ? (
          <CompetitionForm
            action={createCompetition}
            hidden={{ organization_id: org.id, ...(template && typeof from === 'string' && { template: from }) }}
            initial={
              template
                ? { ...competitionInput(template), startDate: '', endDate: '', closeDate: '', ageDate: '' }
                : { country: org.country_code, region: org.region ?? '' }
            }
            countries={countryOptions()}
            timeZones={timeZoneOptions()}
            withBanner
            submitLabel="Create competition"
            pendingLabel="Creating…"
            footnote={
              org.verified_at
                ? 'It starts as a draft that only people in your organization can see. Publish it when you are ready.'
                : 'It starts as a draft that only people in your organization can see. You can publish it once EdgeTime has verified your organization.'
            }
          />
        ) : (
          <p className="max-w-[60ch] text-muted-foreground">
            Only {org.name}’s admins can create competitions. Ask one of them to create it, or to make you an admin.
          </p>
        )}
      </div>
    </main>
  )
}
