import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { safeNextPath } from '@/lib/auth/validation'
import { SignUpForm } from './sign-up-form'

export const metadata: Metadata = { title: 'Create an account — EdgeTime' }

export default async function SignUpPage({ searchParams }: PageProps<'/sign-up'>) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  const carry = next === '/competitions' ? '' : `?next=${encodeURIComponent(next)}`
  return (
    <>
      <AuthHeading title="Create your account">
        One account for organizers, officials, coaches and athletes. You can join or register an organization after signing up.
      </AuthHeading>
      <SignUpForm next={next} />
      <p className="mt-8 text-[15px] text-muted-foreground">
        Already have an account?{' '}
        <Link href={`/sign-in${carry}`} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  )
}
