import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { ForgotPasswordForm } from './forgot-password-form'

export const metadata: Metadata = { title: 'Reset your password — EdgeTime' }

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Reset your password">
        Enter the email you signed up with and we’ll send you a link to choose a new password.
      </AuthHeading>
      <ForgotPasswordForm />
      <p className="mt-8 text-[15px] text-muted-foreground">
        Remembered it?{' '}
        <Link href="/sign-in" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  )
}
