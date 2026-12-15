import type { Metadata } from 'next'
import Link from 'next/link'
import { Fixtures } from '@/components/site/fixtures'
import { PageHeading } from '@/components/site/page-heading'
import { loadFixtures } from '@/lib/fixtures'

export const metadata: Metadata = { title: 'Your feed — EdgeTime' }

/** The athlete's front page: competitions on now and coming up. Entering them comes with registration. */
export default async function FeedPage() {
  const now = new Date()
  const { onNow, upcoming } = await loadFixtures(now, 30)
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="Competitions coming up">
        Open one to see its events, start lists and results. Coaching athletes?{' '}
        <Link href="/my-athletes" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
          Add them to My athletes
        </Link>{' '}
        and enter them yourself.
      </PageHeading>
      <div className="mt-8">
        {onNow.length === 0 && upcoming.length === 0 ? (
          <p className="max-w-[60ch] text-muted-foreground">
            No competitions are published yet. Past meets are on the{' '}
            <Link href="/results" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
              results pages
            </Link>
            .
          </p>
        ) : (
          <Fixtures onNow={onNow} upcoming={upcoming} now={now} bare />
        )}
      </div>
    </main>
  )
}
