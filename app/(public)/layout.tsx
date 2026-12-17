import type { ReactNode } from 'react'
import { PublicHeader } from '@/components/site/public-header'
import { dashboardHref } from '@/lib/dashboard'
import { createClient } from '@/lib/supabase/server'

/** Shell for pages anyone can open. Signed-in visitors get Dashboard instead of Sign in. */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const dashboard = await dashboardHref(await createClient())
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader dashboard={dashboard} />
      {children}
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
