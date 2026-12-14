import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import type { Enums } from '@/lib/supabase/database.types'
import { createClient } from '@/lib/supabase/server'
import { ProfileForm } from './profile-form'

export const metadata: Metadata = { title: 'Your account — EdgeTime' }

const ROLE_LABELS: Record<Enums<'app_role'>, string> = {
  platform_admin: 'Platform admin',
  org_admin: 'Organization admin',
  club_manager: 'Club manager',
  school_manager: 'School manager',
  coach: 'Coach',
  competition_manager: 'Competition manager',
  integration_operator: 'Timing integration operator',
  results_official: 'Results official',
  referee: 'Referee',
}

export default async function AccountPage({ searchParams }: PageProps<'/account'>) {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  const user = userData.user
  if (!user) redirect('/sign-in?next=/account')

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
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Wordmark />
        <form action={signOut}>
          <Button type="submit" variant="outline" size="sm">
            Sign out
          </Button>
        </form>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
        <h1 className="text-[36px] font-extrabold italic leading-[1.02] tracking-tight sm:text-[44px]">Your account</h1>
        <p className="mt-2 text-[17px] text-muted-foreground">Signed in as {user.email}</p>

        {params.notice === 'password-updated' && (
          <div className="mt-6">
            <FormMessage tone="success">Your password has been changed.</FormMessage>
          </div>
        )}

        <section aria-labelledby="details" className="mt-10 border-t-2 border-sprint pt-6">
          <h2 id="details" className="text-[22px] font-bold italic">
            Your details
          </h2>
          <div className="mt-5 max-w-md">
            <ProfileForm fullName={profile?.full_name ?? ''} phone={profile?.phone ?? ''} />
          </div>
        </section>

        <section aria-labelledby="roles" className="mt-12 border-t-2 border-sprint pt-6">
          <h2 id="roles" className="text-[22px] font-bold italic">
            Your roles
          </h2>
          {roles && roles.length > 0 ? (
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {roles.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span className="font-semibold">{ROLE_LABELS[r.role]}</span>
                  <span className="text-muted-foreground">
                    {r.organizations?.name ?? (r.competition_id ? 'Competition' : 'All of EdgeTime')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 max-w-[60ch] text-muted-foreground">
              You don’t have any roles yet. An organization admin adds you to their club, school or federation, or you
              can register your own organization (coming next).
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
