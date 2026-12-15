import Link from 'next/link'
import { Wordmark } from '@/components/site/wordmark'
import { Button } from '@/components/ui/button'

/** Header for public pages: the way home, to every competition's results, and to sign in or the console. */
export function PublicHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-b border-border/70 bg-line">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-3.5 sm:px-8 md:py-4">
        <Wordmark />
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 pl-3 sm:gap-3">
          <Link href="/results" className="rounded-md px-2.5 py-2 text-[15px] font-semibold text-night hover:bg-ice">
            Results
          </Link>
          <Button asChild variant="outline" size="sm" className="border-night/25 text-[15px] font-semibold text-night">
            <Link href={signedIn ? '/account' : '/sign-in'}>
              {signedIn ? (
                <>
                  <span className="sm:hidden">Account</span>
                  <span className="hidden sm:inline">Your account</span>
                </>
              ) : (
                'Sign in'
              )}
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}
