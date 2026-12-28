import type { Metadata } from 'next'
import { Settings } from '@/app/(app)/account/settings'
import { requireViewer } from '@/lib/auth/session'

export const metadata: Metadata = { title: 'Profile and settings — EdgeTime' }

export default async function ProfilePage({ searchParams }: PageProps<'/profile'>) {
  const { supabase, user } = await requireViewer('/profile')
  return <Settings supabase={supabase} user={user} base="/profile" params={await searchParams} />
}
