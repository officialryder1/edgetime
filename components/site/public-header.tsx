import Link from 'next/link'
import { SignInMenu } from '@/components/site/sign-in-menu'
import { Wordmark } from '@/components/site/wordmark'
import { Button } from '@/components/ui/button'

export const REGISTER_HREF = '/sign-up?next=/organizations/new'

/**
 * Header for public pages: every competition, and the way in. Cached pages leave `dashboard` out and it is looked up
 * in the browser. On phones, registering an organization is in the footer.
 */
export function PublicHeader({ dashboard }: { dashboard?: string | null }) {
  return (
    <header className="border-b border-border/70 bg-line">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-3.5 sm:px-8 md:py-4">
        <Wordmark />
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 sm:gap-3">
          <Link href="/results" className="rounded-md px-2 py-2 text-[15px] font-semibold text-night hover:bg-ice sm:px-2.5">
            <span className="sm:hidden">Meets</span>
            <span className="hidden sm:inline">Competitions</span>
          </Link>
          <SignInMenu dashboard={dashboard} />
          <Button asChild size="sm" className="hidden text-[15px] font-semibold md:inline-flex">
            <Link href={REGISTER_HREF}>Register your organization</Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}
