import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { GuestShell } from '@/components/console/guest-shell'
import { getViewer } from '@/lib/auth/session'

/** Registering an organization: open to any signed-in account, since it is how someone becomes an organizer. */
export default async function RegisterLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await getViewer()
  if (!user) redirect('/sign-in?notice=session-ended&next=/organizations/new')
  const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
  return <GuestShell name={profile?.full_name ?? ''}>{children}</GuestShell>
}
