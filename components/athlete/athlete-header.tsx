import Link from 'next/link'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'

const item = 'whitespace-nowrap rounded-md px-1.5 py-2 sm:px-2.5 text-[15px] font-semibold text-night hover:bg-ice'

/** Header for an athlete's or coach's own pages on the public site. */
export function AthleteHeader({ name }: { name: string }) {
  return (
    <header className="border-b border-border/70 bg-line">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-3.5 sm:px-8 md:py-4">
        <Wordmark />
        <nav aria-label="Your account" className="ml-auto flex items-center sm:gap-2 sm:pl-3">
          <Link href="/feed" className={item}>
            Feed
          </Link>
          <Link href="/my-athletes" className={`hidden md:inline-block ${item}`}>
            My athletes
          </Link>
          <Link href="/results" className={`hidden lg:inline-block ${item}`}>
            Results
          </Link>
          <Link href="/profile" className={`sm:max-w-[12rem] sm:truncate ${item}`}>
            <span className="sm:hidden">Profile</span>
            <span className="hidden sm:inline">{name || 'Your profile'}</span>
          </Link>
          <form action={signOut}>
            <button type="submit" className="whitespace-nowrap rounded-md px-1.5 py-2 text-[15px] font-medium sm:px-2.5 text-muted-foreground hover:bg-ice hover:text-night">
              Sign out
            </button>
          </form>
        </nav>
      </div>
    </header>
  )
}
