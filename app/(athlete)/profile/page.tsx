import type { Metadata } from 'next'
import Link from 'next/link'
import { ProfileForm } from '@/app/(app)/account/profile-form'
import { PageHeading } from '@/components/site/page-heading'
import { FormMessage } from '@/components/ui/field'
import { requireViewer } from '@/lib/auth/session'

export const metadata: Metadata = { title: 'Your profile — EdgeTime' }

export default async function ProfilePage({ searchParams }: PageProps<'/profile'>) {
  const { supabase, user } = await requireViewer('/profile')
  const [{ data: profile }, params] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', user.id).single(),
    searchParams,
  ])
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="Your profile">Signed in as {user.email}</PageHeading>
      {params.notice === 'password-updated' && (
        <div className="mt-6">
          <FormMessage tone="success">Your password has been changed.</FormMessage>
        </div>
      )}
      <section aria-labelledby="details" className="mt-10">
        <h2 id="details" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Your details
        </h2>
        <div className="mt-5 max-w-md">
          <ProfileForm fullName={profile?.full_name ?? ''} phone={profile?.phone ?? ''} />
        </div>
      </section>
      <p className="mt-10 text-[15px] text-muted-foreground">
        Want a new password?{' '}
        <Link href="/forgot-password" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
          Send yourself a reset link
        </Link>
        .
      </p>
    </main>
  )
}
