import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { GoogleButton } from '@/components/site/google-button'
import { HostLink } from '@/components/site/support-link'
import { FormMessage } from '@/components/ui/field'
import { safeNextPath } from '@/lib/auth/validation'
import { publicHref, publicSiteUrl } from '@/lib/hosts'
import { onConsoleHost } from '@/lib/site-origin'
import { SignInForm } from './sign-in-form'

export const metadata: Metadata = { title: 'Sign in — EdgeTime' }

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  const linkExpired = params.notice === 'link-expired'
  const sessionEnded = params.notice === 'session-ended'
  const carry = next ? `?next=${encodeURIComponent(next)}` : ''
  const organizers = await onConsoleHost()
  const linkClass = 'font-semibold text-sprint-deep underline-offset-4 hover:underline'

  return (
    <>
      <AuthHeading title={organizers ? 'Admin login' : 'Sign in'}>
        {organizers ? 'For the clubs, schools and federations that run competitions on EdgeTime.' : undefined}
      </AuthHeading>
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
          <FormMessage tone="error">You have been signed out. This also happens when your account is signed in on more than 3 devices. Sign in again to continue.</FormMessage>
        </div>
      )}
      {params.notice === 'away' && (
        <div className="mb-6">
          <FormMessage tone="error">You were signed out because you were away for an hour. Sign in again to continue.</FormMessage>
        </div>
      )}
      {params.notice === 'google-failed' && (
        <div className="mb-6">
          <FormMessage tone="error">Google sign-in did not finish. Try again, or use your email below.</FormMessage>
        </div>
      )}
      {params.notice === 'not-organizer' && (
        <div className="mb-6">
          <FormMessage tone="error">
            That Google account isn’t linked to an organizer. Athletes and coaches sign in on {publicSiteUrl()?.host ?? 'the public site'}.
          </FormMessage>
        </div>
      )}
      <GoogleButton next={next} />
      <SignInForm next={next} />
      {organizers ? (
        <div className="mt-8 grid gap-2 text-[15px] text-muted-foreground">
          <p>
            New here? <HostLink />
          </p>
          <p>
            Athlete or coach?{' '}
            <Link href={publicHref('/sign-in')} className={linkClass}>
              Sign in on {publicSiteUrl()?.host ?? 'the public site'}
            </Link>
          </p>
        </div>
      ) : (
        <p className="mt-8 text-[15px] text-muted-foreground">
          New to EdgeTime?{' '}
          <Link href={`/sign-up${carry}`} className={linkClass}>
            Create an account
          </Link>
        </p>
      )}
    </>
  )
}
