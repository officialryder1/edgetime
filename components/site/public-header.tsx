import Link from 'next/link'
import { LanguageMenu } from '@/components/site/language-menu'
import { SignInMenu } from '@/components/site/sign-in-menu'
import { Wordmark } from '@/components/site/wordmark'

/**
 * Header for public pages: every competition, and the way in. Cached pages leave `dashboard` out and it is looked up
 * in the browser. Hosting a meet is on /for-organizers. Phones have no room for Competitions: the logo opens the same list.
 */
export function PublicHeader({ dashboard }: { dashboard?: string | null }) {
  return (
    <header className="bg-night">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-3.5 sm:px-8 md:py-4">
        <Wordmark tone="white" />
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 sm:gap-3">
          <Link href="/results" className="hidden rounded-md px-2.5 py-2 text-[15px] font-semibold text-line hover:bg-white/10 sm:block">
            Competitions
          </Link>
          <LanguageMenu />
          <SignInMenu dashboard={dashboard} />
        </nav>
      </div>
    </header>
  )
}
