import type { ReactNode } from 'react'
import { PublicHeader } from '@/components/site/public-header'
import { createClient } from '@/lib/supabase/server'

/** Shell for pages anyone can open. Signed-in visitors are offered their account instead of sign in. */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader signedIn={Boolean(data?.claims?.sub)} />
      {children}
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
