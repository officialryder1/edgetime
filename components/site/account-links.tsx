'use client'

import Link from 'next/link'
import { useDashboard } from '@/components/site/sign-in-menu'
import { cn } from '@/lib/utils'

const LINK = 'font-semibold text-sprint-deep underline-offset-4 hover:underline'

/** The homepage hero's line under the buttons: sign up or sign in, or, once signed in, the way to the dashboard. */
export function HeroAccountLine() {
  const dashboard = useDashboard()
  return (
    // Hidden, not removed, while the browser asks: the line keeps its place so the page does not jump.
    <p className={cn('mt-6 text-[15px] text-muted-foreground', dashboard === undefined && 'invisible')}>
      {dashboard ? (
        <>
          You&rsquo;re signed in.{' '}
          <a href={dashboard} className={LINK}>
            Open your dashboard
          </a>
          .
        </>
      ) : (
        <>
          Athlete, coach or official?{' '}
          <Link href="/sign-up" className={LINK}>
            Create an account
          </Link>
          . Already have one?{' '}
          <Link href="/sign-in" className={LINK}>
            Sign in
          </Link>
          .
          <br />
          Just here to watch?{' '}
          <Link href="/results" className={LINK}>
            Follow the results
          </Link>
          , no account needed.
        </>
      )}
    </p>
  )
}

/** Footer account links: Dashboard when signed in, else Sign in and Create an account. */
export function FooterAccountLinks({ className }: { className: string }) {
  const dashboard = useDashboard()
  if (dashboard) {
    return (
      <a href={dashboard} className={className}>
        Dashboard
      </a>
    )
  }
  return (
    <>
      <Link href="/sign-in" className={className}>
        Sign in
      </Link>
      <Link href="/sign-up" className={className}>
        Create an account
      </Link>
    </>
  )
}
