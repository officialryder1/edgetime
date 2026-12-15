import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { AthleteHeader } from '@/components/athlete/athlete-header'
import { requireViewer } from '@/lib/auth/session'
import { TERMS_VERSION } from '@/lib/terms'

/** An athlete's or coach's own pages on the public site: their feed of competitions and their profile. */
export default async function AthleteLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await requireViewer('/feed')
  const [{ data: profile }, { data: athlete }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    supabase.from('athlete_profiles').select('terms_version').eq('user_id', user.id).maybeSingle(),
  ])
  // First visit, or terms that changed since they last accepted: details and terms first.
  if (athlete?.terms_version !== TERMS_VERSION) redirect('/onboarding')
  return (
    <div className="flex min-h-dvh flex-col">
      <AthleteHeader name={profile?.full_name ?? ''} />
      {children}
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
