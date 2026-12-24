import type { ReactNode } from 'react'
import { AthleteHeader } from '@/components/athlete/athlete-header'
import { OfflineReading } from '@/components/results/offline-reading'
import { PublicHeader } from '@/components/site/public-header'
import { dashboardHref } from '@/lib/dashboard'
import { photoUrls } from '@/lib/photos'
import { createClient } from '@/lib/supabase/server'

/**
 * Shell for pages anyone can open. Signed-in visitors get Dashboard instead of Sign in; athletes and coaches keep
 * their own tabs (Feed, My meets, …), so clicking Results does not swap the navigation under them.
 */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient()
  const dashboard = await dashboardHref(supabase)
  const { data: claims } = dashboard ? await supabase.auth.getClaims() : { data: null }
  const userId = claims?.claims?.sub
  const [{ data: athlete }, { data: profile }] = userId
    ? await Promise.all([
        supabase.from('athlete_profiles').select('user_id').eq('user_id', userId).maybeSingle(),
        supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
      ])
    : [{ data: null }, { data: null }]
  const renderedAt = new Date().toISOString()
  if (athlete) {
    const photos = await photoUrls(supabase, [athlete.user_id])
    return (
      <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
        <AthleteHeader name={profile?.full_name ?? ''} photo={photos.get(athlete.user_id)} console={dashboard !== '/feed' ? dashboard : null} />
        {children}
        <OfflineReading renderedAt={renderedAt} />
        <div aria-hidden="true" className="h-2 bg-sprint-deep" />
      </div>
    )
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader dashboard={dashboard} />
      {children}
      <OfflineReading renderedAt={renderedAt} />
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
