import type { Metadata } from 'next'
import Link from 'next/link'
import { AppHeader } from '@/components/site/app-header'
import { PageHeading } from '@/components/site/page-heading'
import { buttonVariants } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { requireViewer } from '@/lib/auth/session'
import { ROLE_LABELS } from '@/lib/orgs'
import { ProfileForm } from './profile-form'

export const metadata: Metadata = { title: 'Your account — EdgeTime' }

export default async function AccountPage({ searchParams }: PageProps<'/account'>) {
  const { supabase, user, isPlatformAdmin } = await requireViewer('/account')

  const [{ data: profile }, { data: roles }, params] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', user.id).single(),
    supabase
      .from('role_assignments')
      .select('id, role, organization_id, competition_id, organizations(name)')
      .eq('user_id', user.id)
      .order('created_at'),
    searchParams,
  ])

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader current="account" isPlatformAdmin={isPlatformAdmin} />

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
        <PageHeading title="Your account">Signed in as {user.email}</PageHeading>

        {params.notice === 'password-updated' && (
          <div className="mt-6">
            <FormMessage tone="success">Your password has been changed.</FormMessage>
          </div>
        )}

        <section aria-labelledby="details" className="mt-10">
          <h2 id="details" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Your details
          </h2>
          <div className="mt-5 max-w-md">
            <ProfileForm fullName={profile?.full_name ?? ''} phone={profile?.phone ?? ''} />
          </div>
        </section>

        <section aria-labelledby="roles" className="mt-12">
          <h2 id="roles" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Your roles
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
      </main>
    </div>
  )
}
