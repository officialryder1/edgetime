import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { FormMessage } from '@/components/ui/field'
import { safeNextPath } from '@/lib/auth/validation'
import { SignInForm } from './sign-in-form'

export const metadata: Metadata = { title: 'Sign in — EdgeTime' }

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  const linkExpired = params.notice === 'link-expired'
  const sessionEnded = params.notice === 'session-ended'
  const carry = next === '/competitions' ? '' : `?next=${encodeURIComponent(next)}`

  return (
    <>
      <AuthHeading title="Sign in" />
      {linkExpired && (
        <div className="mb-6">
          <FormMessage tone="error">
            That link has expired or was already used. Sign in below, or{' '}
            <Link href="/forgot-password" className="font-semibold underline underline-offset-4">
              request a new one
            </Link>
            .
          </FormMessage>
        </div>
      )}
      {sessionEnded && (
        <div className="mb-6">
          <FormMessage tone="error">Your session has ended. Sign in again to continue.</FormMessage>
        </div>
      )}
      <SignInForm next={next} />
      <p className="mt-8 text-[15px] text-muted-foreground">
        New to EdgeTime?{' '}
        <Link href={`/sign-up${carry}`} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  )
}
