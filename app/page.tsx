import Link from 'next/link'
import { MeetSearch } from '@/components/competitions/meet-search'
import { MeetSection } from '@/components/competitions/meet-list'
import { PublicHeader } from '@/components/site/public-header'
import { SiteFooter } from '@/components/site/site-footer'
import { loadFixtures } from '@/lib/fixtures'

// The competitions list is refreshed at most once a minute and shared by every visitor.
export const revalidate = 60

const LANES = 'repeating-linear-gradient(180deg, rgb(255 255 255 / .3) 0 2px, transparent 2px 38px)'

/** The front page is the list of meets. What EdgeTime does for organizers is on /for-organizers. */
export default async function Home() {
  const now = new Date()
  const { onNow, upcoming, past } = await loadFixtures(now)
  const empty = onNow.length + upcoming.length + past.length === 0
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="flex-1">
        <div className="relative isolate bg-sprint-deep text-line">
          <span aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_right,transparent_50%,black)]" style={{ backgroundImage: LANES }} />
          <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
            <h1 className="text-[34px] font-extrabold italic leading-[1.02] tracking-tight sm:text-[48px]">Find a meet, follow the results</h1>
            <div className="mt-5 max-w-2xl">
              <MeetSearch />
            </div>
          </div>
        </div>

        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-8 sm:px-8 sm:py-10">
          <MeetSection title="On now" items={onNow} now={now} />
          <MeetSection title="Coming up" items={upcoming} now={now} />
          <MeetSection title="Recent results" items={past} now={now} />
          {empty ? (
            <p className="text-muted-foreground">No competitions are published yet. New ones appear here as soon as an organizer publishes them.</p>
          ) : (
            <Link href="/results" className="justify-self-start py-2 text-[16px] font-semibold text-sprint-deep underline-offset-4 hover:underline">
              See all competitions
            </Link>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
