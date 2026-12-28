import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { requireViewer } from '@/lib/auth/session'
import { ROLE_LABELS } from '@/lib/orgs'
import { Settings } from './settings'

export const metadata: Metadata = { title: 'Profile and settings — EdgeTime' }

export default async function AccountPage({ searchParams }: PageProps<'/account'>) {
  const { supabase, user } = await requireViewer('/account')

  const [{ data: roles }, params] = await Promise.all([
    supabase
      .from('role_assignments')
      .select('id, role, organization_id, competition_id, organizations(name)')
      .eq('user_id', user.id)
      .order('created_at'),
    searchParams,
  ])

  return (
      <Settings supabase={supabase} user={user} base="/account" params={params}>
        <section aria-labelledby="roles" className="mt-12">
          <h2 id="roles" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Organizations and roles
          </h2>
          {roles && roles.length > 0 ? (
            <ul className="divide-y divide-border border-b border-border">
              {roles.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span className="font-semibold">{ROLE_LABELS[r.role]}</span>
                  {r.organization_id ? (
                    <Link
                      href={`/organizations/${r.organization_id}`}
                      className="text-sprint-deep underline-offset-4 hover:underline"
                    >
                      {r.organizations?.name ?? 'Organization'}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{r.competition_id ? 'A competition' : 'All of EdgeTime'}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 max-w-[60ch] text-muted-foreground">
              You don’t have any roles yet. An organization admin can add you to their club, school or federation, or
              you can register your own.
            </p>
          )}
          <Link href="/organizations/new" className={buttonVariants({ variant: 'outline', className: 'mt-6' })}>
            Register an organization
          </Link>
        </section>
      </Settings>
  )
}
