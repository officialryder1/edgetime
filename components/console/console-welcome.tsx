import Link from 'next/link'
import { resultsHref } from '@/lib/hosts'
import { PageHeading } from '@/components/site/page-heading'

const linkClass = 'font-semibold text-sprint-deep underline-offset-4 hover:underline'

/**
 * What someone without a part in any competition sees on the console's front page: what this side of EdgeTime is
 * for, and the way in for each kind of visitor.
 */
export function ConsoleWelcome() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="This is where organizers run their meets">
        Your account is not part of an organization yet, so there is nothing to manage here.
      </PageHeading>

      <dl className="mt-10 divide-y divide-border border-y border-border">
        <div className="grid gap-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-8">
          <dt className="text-[17px] font-bold italic text-night">Running a meet?</dt>
          <dd className="text-muted-foreground">
            <Link href="/organizations/new" className={linkClass}>
              Register your club, school or federation
            </Link>
            . EdgeTime checks it, and then you can create competitions.
          </dd>
        </div>
        <div className="grid gap-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-8">
          <dt className="text-[17px] font-bold italic text-night">Helping run one?</dt>
          <dd className="text-muted-foreground">
            Ask an admin of the organization to invite you. The link in the invitation email brings you straight in.
          </dd>
        </div>
        <div className="grid gap-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-8">
          <dt className="text-[17px] font-bold italic text-night">Athlete or coach?</dt>
          <dd className="text-muted-foreground">
            Results and start lists are on the{' '}
            <Link href={resultsHref()} className={linkClass}>
              public results pages
            </Link>
            . Your name and phone number are on{' '}
            <Link href="/account" className={linkClass}>
              your account
            </Link>
            .
          </dd>
        </div>
      </dl>
    </main>
  )
}
