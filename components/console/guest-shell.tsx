import type { ReactNode } from 'react'
import Link from 'next/link'
import { resultsHref } from '@/lib/hosts'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'

/**
 * Signed-in pages for someone with no part in running competitions yet (athletes, coaches, new sign-ups): the
 * public site's light header instead of the organizer sidebar. Registering an organization or accepting an
 * invitation gives them a role, and the console appears.
 */
export function GuestShell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border/70 bg-line">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-3.5 sm:px-8 md:py-4">
          <Wordmark />
          <nav aria-label="Main" className="ml-auto flex items-center gap-1 pl-3 sm:gap-2">
            <Link href={resultsHref()} className="hidden rounded-md px-2.5 py-2 sm:inline-block text-[15px] font-semibold text-night hover:bg-ice">
              Results
            </Link>
            <Link href="/account" className="whitespace-nowrap rounded-md px-2.5 py-2 sm:max-w-[12rem] sm:truncate text-[15px] font-semibold text-night hover:bg-ice">
              <span className="sm:hidden">Account</span>
              <span className="hidden sm:inline">{name || 'Your account'}</span>
            </Link>
            <form action={signOut}>
              <button type="submit" className="whitespace-nowrap rounded-md px-2.5 py-2 text-[15px] font-medium text-muted-foreground hover:bg-ice hover:text-night">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>
      {children}
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
