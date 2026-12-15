import type { ReactNode } from 'react'
import { AthleteHeader } from '@/components/athlete/athlete-header'
import { requireViewer } from '@/lib/auth/session'

/** An athlete's or coach's own pages on the public site: their feed of competitions and their profile. */
export default async function AthleteLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await requireViewer('/feed')
  const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
  return (
    <div className="flex min-h-dvh flex-col">
      <AthleteHeader name={profile?.full_name ?? ''} />
      {children}
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
