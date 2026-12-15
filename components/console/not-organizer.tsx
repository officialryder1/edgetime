import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { buttonVariants } from '@/components/ui/button'
import { ATHLETE_HOME, publicHref } from '@/lib/hosts'

const linkClass = 'font-semibold text-sprint-deep underline-offset-4 hover:underline'

/** What an account without any role sees on the console: it is for organizers, and where to go instead. */
export function NotOrganizer({ email }: { email: string }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="This account isn't linked to an organizer">
        You are signed in as {email}. This part of EdgeTime is for the clubs, schools and federations that run
        competitions.
      </PageHeading>

      <div className="mt-8">
        <Link href={publicHref(ATHLETE_HOME)} className={buttonVariants({ size: 'lg' })}>
          Go to your EdgeTime account
        </Link>
      </div>

      <dl className="mt-12 divide-y divide-border border-y border-border">
        <div className="grid gap-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-8">
          <dt className="text-[17px] font-bold italic text-night">Running a meet?</dt>
          <dd className="text-muted-foreground">
            <Link href="/organizations/new" className={linkClass}>
              Register your club, school or federation
            </Link>
            . Once EdgeTime has checked it, you can create competitions here.
          </dd>
        </div>
        <div className="grid gap-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-8">
          <dt className="text-[17px] font-bold italic text-night">Helping run one?</dt>
          <dd className="text-muted-foreground">
            Ask an admin of the organization to invite you. The link in the invitation email gives this account access.
          </dd>
        </div>
      </dl>
    </main>
  )
}
