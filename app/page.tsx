import Link from 'next/link'
import { MeetFilters } from '@/components/competitions/meet-filters'
import { MeetSection } from '@/components/competitions/meet-list'
import { PublicHeader } from '@/components/site/public-header'
import { SiteFooter } from '@/components/site/site-footer'
import { loadHighlights } from '@/lib/fixtures'
import { readFilters } from '@/lib/meet-filters'
import { countryOptions } from '@/lib/orgs'

// Highlights are refreshed at most once a minute and shared by every visitor. Filtering opens /results.
export const revalidate = 60

/** The front page is the list of meets. What EdgeTime does for organizers is on /for-organizers. */
export default async function Home() {
  const now = new Date()
  const highlights = await loadHighlights(now)
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <h1 className="sr-only">Athletics meets, start lists and results</h1>
        <MeetFilters value={readFilters(() => '')} countries={countryOptions()} />
        <div className="mt-8">
          <MeetSection title="Highlights" items={highlights} now={now} />
          {highlights.length === 0 ? (
            <p className="text-muted-foreground">No meets are published yet. New ones appear here as soon as an organizer publishes them.</p>
          ) : (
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
