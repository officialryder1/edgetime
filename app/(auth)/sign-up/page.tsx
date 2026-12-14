import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { SignUpForm } from './sign-up-form'

export const metadata: Metadata = { title: 'Create an account — EdgeTime' }

export default function SignUpPage() {
  return (
    <>
      <AuthHeading title="Create your account">
        One account for organizers, officials, coaches and athletes. You can join or register an organization after signing up.
      </AuthHeading>
      <SignUpForm />
      <p className="mt-8 text-[15px] text-muted-foreground">
        Already have an account?{' '}
        <Link href="/sign-in" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  )
}
