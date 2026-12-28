import type { ReactNode } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AthleteHeader } from '@/components/athlete/athlete-header'
import { requireViewer } from '@/lib/auth/session'
import { dashboardHref } from '@/lib/dashboard'
import { PATH_HEADER, safeNextPath } from '@/lib/auth/validation'
import { photoUrls } from '@/lib/photos'
import { TERMS_VERSION } from '@/lib/terms'

/** An athlete's or coach's own pages on the public site: their feed of competitions and their profile. */
export default async function AthleteLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await requireViewer('/feed')
  const [{ data: profile }, { data: athlete }, dashboard, photos] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    supabase.from('athlete_profiles').select('terms_version').eq('user_id', user.id).maybeSingle().throwOnError(),
    dashboardHref(supabase),
    photoUrls(supabase, [user.id]),
  ])
  // First visit, or terms that changed since they last accepted: details and terms first.
  // Back to the page they opened (a Register link, say) once that is done.
  if (athlete?.terms_version !== TERMS_VERSION) {
    const back = safeNextPath((await headers()).get(PATH_HEADER))
    redirect(back ? `/onboarding?next=${encodeURIComponent(back)}` : '/onboarding')
  }
  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      <AthleteHeader name={profile?.full_name ?? ''} photo={photos.get(user.id)} console={dashboard !== '/feed' ? dashboard : null} />
      {children}
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
