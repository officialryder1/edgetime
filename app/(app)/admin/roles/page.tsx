import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { formatDate } from '@/lib/format'
import { ROLE_LABELS } from '@/lib/orgs'
import { GrantForm } from './grant-form'
import { RevokeButton } from './revoke-button'

export default async function AdminRolesPage({ searchParams }: PageProps<'/admin/roles'>) {
  const { notice } = await searchParams
  const { supabase, user } = await requirePlatformAdmin('/admin/roles')

  const [{ data: roles }, { data: orgs }] = await Promise.all([
    supabase
      .from('role_assignments')
      .select('id, role, user_id, organization_id, competition_id, created_at, profiles!role_assignments_user_id_fkey(full_name), organizations(name)')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('organizations').select('id, name').order('name').limit(1000),
  ])

  const userIds = [...new Set((roles ?? []).map((r) => r.user_id))]
  const { data: emails } = userIds.length ? await supabase.rpc('admin_user_emails', { p_ids: userIds }) : { data: [] }
  const emailOf = new Map((emails ?? []).map((e) => [e.id, e.email]))

  return (
    <div className="grid gap-12 lg:grid-cols-[20rem_1fr] lg:gap-16">
      <div>
        {notice === 'not-removed' && (
          <div className="mb-6">
            <FormMessage tone="error">Not removed: that person still has the role. Check the list and try again.</FormMessage>
            <ForgetNotice />
          </div>
        )}
        <PageHeading title="Roles">Give someone access by the email they signed up with.</PageHeading>
        <div className="mt-8">
          <GrantForm organizations={orgs ?? []} />
        </div>
      </div>

      <section aria-labelledby="current">
        <h2 id="current" className="flex items-baseline gap-3 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Who has which role
          <span className="font-display text-[20px] not-italic tabular-nums text-muted-foreground">{roles?.length ?? 0}</span>
        </h2>
        <ul className="divide-y divide-border border-b border-border">
          {(roles ?? []).map((r) => {
            const name = r.profiles?.full_name || 'Name not set'
            const scope = r.organizations?.name ?? 'a deleted organization'
            const isSelfAdmin = r.user_id === user.id && r.role === 'platform_admin'
            return (
              <li key={r.id} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[6.5rem_1fr_auto] sm:items-center">
                <span className="font-display text-[17px] font-semibold tabular-nums text-muted-foreground">
                  {formatDate(r.created_at)}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-night">
                    {name}
                    {r.user_id === user.id && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </p>
                  <p className="truncate text-[15px] text-muted-foreground">{emailOf.get(r.user_id)}</p>
                  <p className="text-[15px]">
                    <span className="font-medium text-night">{ROLE_LABELS[r.role]}</span>
                    {r.organization_id ? (
                      <>
                        <span className="text-muted-foreground"> at </span>
                        <Link href={`/organizations/${r.organization_id}`} className="text-sprint-deep underline-offset-4 hover:underline">
                          {scope}
                        </Link>
                      </>
                    ) : (
                      <span className="text-muted-foreground">{r.competition_id ? ' for a competition' : ', across all of EdgeTime'}</span>
                    )}
                  </p>
                </div>
                {isSelfAdmin ? (
                  <span className="text-[15px] text-muted-foreground sm:text-right">Another admin must remove this</span>
                ) : (
                  <div className="-ml-3 justify-self-start sm:ml-0 sm:justify-self-end">
                    <RevokeButton id={r.id} summary={`${ROLE_LABELS[r.role]} from ${name}`} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
