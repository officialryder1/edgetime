import type { Metadata } from 'next'
import Link from 'next/link'
import { YourDetails } from '@/app/(app)/account/your-details'
import { PageHeading } from '@/components/site/page-heading'
import { FormMessage } from '@/components/ui/field'
import { requireViewer } from '@/lib/auth/session'

export const metadata: Metadata = { title: 'Your profile — EdgeTime' }

export default async function ProfilePage({ searchParams }: PageProps<'/profile'>) {
  const { supabase, user } = await requireViewer('/profile')
  const params = await searchParams
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="Your profile">Signed in as {user.email}</PageHeading>
      {params.notice === 'password-updated' && (
        <div className="mt-6">
          <FormMessage tone="success">Your password has been changed.</FormMessage>
        </div>
      )}
      <YourDetails supabase={supabase} userId={user.id} />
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
