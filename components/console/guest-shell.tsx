import type { ReactNode } from 'react'
import Link from 'next/link'
import { publicHref } from '@/lib/hosts'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'

/**
 * Console pages for someone with no part in running competitions yet: the public site's light header instead of the
 * organizer sidebar. Used for registering an organization and for the "not linked to an organizer" page. With `desk` it is
 * a call room or event official's whole console.
 */
export function GuestShell({ name, desk, children }: { name: string; desk?: { meets: number }; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border/70 bg-line print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-3.5 sm:px-8 md:py-4">
          {/* Their way back to the list; on a phone the logo is the only one with room. */}
          {desk ? <Wordmark href="/competitions" label="EdgeTime, your meets" /> : <Wordmark />}
          <nav aria-label="Main" className="ml-auto flex items-center gap-1 pl-3 sm:gap-2">
            {desk && (
              <Link href="/competitions" className="hidden whitespace-nowrap rounded-md px-2.5 py-2 text-[15px] font-semibold text-night hover:bg-ice sm:inline-block">
                {desk.meets > 1 ? 'My meets' : 'Check-in'}
              </Link>
            )}
            <Link href={publicHref('/results')} className="hidden rounded-md px-2.5 py-2 sm:inline-block text-[15px] font-semibold text-night hover:bg-ice">
              {desk ? 'Public results' : 'Results'}
            </Link>
            <Link href={desk ? '/account' : publicHref('/profile')} className="whitespace-nowrap rounded-md px-2.5 py-2 sm:max-w-[12rem] sm:truncate text-[15px] font-semibold text-night hover:bg-ice">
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
      <div aria-hidden="true" className="h-2 bg-sprint-deep print:hidden" />
    </div>
  )
}
