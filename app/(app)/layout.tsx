import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { GuideProvider } from '@/components/competitions/beginner-guide'
import { ConsoleShell } from '@/components/console/console-shell'
import { GuestShell } from '@/components/console/guest-shell'
import { NotOrganizer } from '@/components/console/not-organizer'
import { getViewer } from '@/lib/auth/session'
import { loadConsole } from '@/lib/console'
import { GUIDE, REMEMBERED_COMPETITION, SIDEBAR_COLLAPSED } from '@/lib/hosts'

/** Shell for every signed-in page: the organizer console. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { supabase, user, isPlatformAdmin } = await getViewer()
  // proxy.ts already sends signed-out visitors to sign-in. Reaching here without a user means the
  // cookie outlived the account or session, so say so (and let the proxy show sign-in).
  if (!user) redirect('/sign-in?notice=session-ended')

  const [{ data: profile }, console_, pending, jar] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    loadConsole(),
    isPlatformAdmin
      ? supabase.from('organizations').select('id', { count: 'exact', head: true }).is('verified_at', null)
      : Promise.resolve({ count: 0 }),
    cookies(),
  ])
  const remembered = jar.get(REMEMBERED_COMPETITION)?.value ?? null
  // The console is for organizers only: an account with no role gets an explanation instead of the page it asked for.
  if (!console_.isOrganizer) {
    return (
      <GuestShell name={profile?.full_name ?? ''}>
        <NotOrganizer email={user.email ?? ''} />
      </GuestShell>
    )
  }

  // A call room or event official gets their own pages and nothing around them.
  if (console_.deskOnly) {
    return (
      <GuestShell name={profile?.full_name ?? ''} desk={{ meets: console_.competitions.length }}>
        {children}
      </GuestShell>
    )
  }

  return (
    <ConsoleShell
      sidebarCollapsed={jar.get(SIDEBAR_COLLAPSED)?.value === '1'}
      data={{
        name: profile?.full_name ?? '',
        email: user.email ?? '',
        competitions: console_.competitions,
        organizations: console_.organizations,
        isPlatformAdmin,
        pendingVerifications: pending.count ?? 0,
        rememberedId: console_.competitions.some((c) => c.id === remembered) ? remembered : null,
      }}
    >
      <GuideProvider initial={jar.get(GUIDE)?.value ?? null}>{children}</GuideProvider>
    </ConsoleShell>
  )
}
