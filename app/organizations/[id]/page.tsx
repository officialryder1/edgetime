import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AppHeader } from '@/components/site/app-header'
import { PageHeading } from '@/components/site/page-heading'
import { VerificationStatus } from '@/components/site/verification-status'
import { FormMessage } from '@/components/ui/field'
import { requireViewer } from '@/lib/auth/session'
import { formatDate } from '@/lib/format'
import { countryName, ORG_KIND_LABEL, ROLE_LABELS } from '@/lib/orgs'

export const metadata: Metadata = { title: 'Organization — EdgeTime' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function OrganizationPage({ params, searchParams }: PageProps<'/organizations/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()

  const { supabase, user, isPlatformAdmin } = await requireViewer(`/organizations/${id}`)

  // RLS decides visibility: verified organizations, ones you belong to, or all for platform admins.
  const [{ data: org }, { data: members }] = await Promise.all([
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
  ])
  if (!org) notFound()

  const facts = [
    { label: 'Type', value: ORG_KIND_LABEL[org.kind] },
    { label: 'Country', value: countryName(org.country_code) },
    ...(org.region ? [{ label: 'State or region', value: org.region }] : []),
    { label: 'Registered', value: formatDate(org.created_at) },
  ]

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader isPlatformAdmin={isPlatformAdmin} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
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

        <section aria-labelledby="people" className="mt-12">
          <h2 id="people" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            People
          </h2>
          {members && members.length > 0 ? (
            <ul className="divide-y divide-border border-b border-border">
              {members.map((m) => (
                <li key={m.id} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[1fr_14rem_8rem]">
                  <span className="min-w-0 truncate font-semibold">
                    {m.profiles?.full_name || 'Name not set'}
                    {m.user_id === user.id && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </span>
                  <span className="text-muted-foreground">{ROLE_LABELS[m.role]}</span>
                  <span className="col-span-2 font-display text-[15px] tabular-nums text-muted-foreground sm:col-span-1 sm:text-right">
                    since {formatDate(m.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted-foreground">Only organization admins can see who belongs to this organization.</p>
          )}
          <p className="mt-4 max-w-[60ch] text-[15px] text-muted-foreground">
            Adding coaches and managers by email comes next. Until then, an EdgeTime admin can add people for you.
          </p>
        </section>
      </main>
    </div>
  )
}
