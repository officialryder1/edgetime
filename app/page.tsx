import Link from 'next/link'
import { connection } from 'next/server'
import { MeetFilters } from '@/components/competitions/meet-filters'
import { HomeMeets } from '@/components/competitions/home-meets'
import { PublicHeader } from '@/components/site/public-header'
import { SiteFooter } from '@/components/site/site-footer'
import { dateSpan } from '@/lib/fixture-dates'
import { loadHomeMeets } from '@/lib/fixtures'
import { readFilters } from '@/lib/meet-filters'
import { countryOptions } from '@/lib/orgs'
import { shareFor } from '@/lib/share'

// Meets are refreshed at most once a minute and shared by every visitor. Filtering opens /results.
const sharedHomeMeets = shareFor(60, () => loadHomeMeets(new Date()))

/** The front page is the list of meets. What EdgeTime does for organizers is on /for-organizers. */
export default async function Home() {
  await connection()
  const now = new Date()
  const meets = (await sharedHomeMeets()).map((f) => ({ ...f, dates: dateSpan(f, true) }))
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <h1 className="sr-only">Athletics meets, start lists and results</h1>
        <MeetFilters value={readFilters(() => '')} countries={countryOptions()} />
        <div className="mt-8">
          <HomeMeets meets={meets} renderedAt={now.toISOString()} />
          {meets.length > 0 && (
            <Link href="/results" className="mt-5 inline-block py-2 text-[16px] font-semibold text-sprint-deep underline-offset-4 hover:underline">
              See all meets
            </Link>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
