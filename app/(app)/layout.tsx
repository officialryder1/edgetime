import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { AppHeader } from '@/components/site/app-header'
import { AppSidebar } from '@/components/site/app-sidebar'
import { getViewer } from '@/lib/auth/session'

/** Shell for every signed-in page: sidebar on desktop, top header on phones and tablets. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { supabase, user, isPlatformAdmin } = await getViewer()
  // proxy.ts already sends signed-out visitors to sign-in. Reaching here without a user means the
  // cookie outlived the account or session, so say so (and let the proxy show sign-in).
  if (!user) redirect('/sign-in?notice=session-ended')

  const [{ data: profile }, { data: memberships }, pending] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    supabase
      .from('role_assignments')
      .select('organization_id, organizations(id, name)')
      .eq('user_id', user.id)
      .not('organization_id', 'is', null),
    isPlatformAdmin
      ? supabase.from('organizations').select('id', { count: 'exact', head: true }).is('verified_at', null)
      : Promise.resolve({ count: 0 }),
  ])

  // One entry per organization, even when the person holds several roles in it.
  const organizations = [
    ...new Map(
      (memberships ?? []).flatMap((m) => (m.organizations ? [[m.organizations.id, m.organizations] as const] : [])),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name))

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <AppSidebar
        data={{
          name: profile?.full_name ?? '',
          email: user.email ?? '',
          organizations,
          isPlatformAdmin,
          pendingVerifications: pending.count ?? 0,
        }}
      />
      <div className="flex min-h-dvh min-w-0 flex-col">
        <AppHeader isPlatformAdmin={isPlatformAdmin} />
        {children}
      </div>
    </div>
  )
}
