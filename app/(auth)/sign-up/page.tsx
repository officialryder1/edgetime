import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { GoogleButton } from '@/components/site/google-button'
import { safeNextPath } from '@/lib/auth/validation'
import { SignUpForm } from './sign-up-form'

export const metadata: Metadata = { title: 'Create an account — EdgeTime' }

export default async function SignUpPage({ searchParams }: PageProps<'/sign-up'>) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  const carry = next ? `?next=${encodeURIComponent(next)}` : ''
  return (
    <>
      <AuthHeading title="Create your account">
        {next === '/organizations/new'
          ? 'First your account, then your club, school or federation.'
          : 'For athletes and coaches: follow competitions and enter them online.'}
      </AuthHeading>
      <GoogleButton next={next} />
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
