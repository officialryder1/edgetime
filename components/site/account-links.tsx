'use client'

import Link from 'next/link'
import { useDashboard } from '@/components/site/sign-in-menu'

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
