import Link from 'next/link'
import { CARD_GRID, CompetitionCard, type CompetitionCardProps } from '@/components/competitions/competition-card'
import { dayOf } from '@/lib/fixture-dates'
import type { Fixture } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

function FixtureCard({ f, ...rest }: { f: Fixture } & Pick<CompetitionCardProps, 'live' | 'action' | 'priority'>) {
  return (
    <CompetitionCard
      href={`/results/${f.id}`}
      name={f.name}
      startsAt={f.startsAt}
      endsAt={f.endsAt}
      timeZone={f.timeZone}
      place={f.place}
      countryCode={f.countryCode}
      bannerPath={f.bannerPath}
      organization={f.organization}
      status={f.status}
      {...rest}
    />
  )
}

/**
 * The home page's fixtures: meets on right now as dark cards that lead to their live results, then the
 * next ones as banner cards with the date set large in a chip, then the last finished ones (home page only).
 * Hidden when nothing is published.
 */
export function Fixtures({
  onNow,
  upcoming,
  past = [],
  now,
  bare = false,
}: {
  onNow: Fixture[]
  upcoming: Fixture[]
  past?: Fixture[]
  now: Date
  bare?: boolean
}) {
  if (onNow.length === 0 && upcoming.length === 0 && past.length === 0) return null
  // `bare`: just the lists, for a page that has its own heading (the athlete feed).
  return (
    <section aria-labelledby={bare ? undefined : 'fixtures'} aria-label={bare ? 'Competitions' : undefined} className={bare ? '' : 'border-y border-border bg-ice/70'}>
      <div className={bare ? '' : 'mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16'}>
        <div className={bare ? 'hidden' : 'flex flex-wrap items-end justify-between gap-x-6 gap-y-2'}>
          <h2 id="fixtures" className="text-[34px] font-extrabold italic leading-[1.02] tracking-tight sm:text-[44px]">
            Competitions
          </h2>
          <Link href="/results" className="pb-1 text-[16px] font-semibold text-sprint-deep underline-offset-4 hover:underline">
            All competitions and results
          </Link>
        </div>

        {onNow.length > 0 && (
          <ul className={cn(CARD_GRID, bare ? '' : 'mt-8')} aria-label="Live">
            {onNow.map((f, i) => (
              <li key={f.id}>
                <FixtureCard f={f} live={dayOf(f, now) ?? true} action="Follow the results" priority={i === 0} />
              </li>
            ))}
          </ul>
        )}

        {upcoming.length > 0 && (
          <div className={bare && onNow.length === 0 ? '' : 'mt-10'}>
            <h3 className={bare && onNow.length === 0 ? 'sr-only' : 'text-[22px] font-bold italic leading-tight text-night'}>Coming up</h3>
            <ul className={cn(CARD_GRID, 'mt-4')}>
              {upcoming.map((f, i) => (
                // On the home page a phone shows the next three; the rest are a tap away on /results.
                <li key={f.id} className={!bare && i >= 3 ? 'hidden sm:block' : undefined}>
                  <FixtureCard f={f} action="Events and start lists" />
                </li>
              ))}
            </ul>
            {!bare && upcoming.length > 3 && (
              <p className="mt-5 sm:hidden">
                <Link href="/results" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                  See all {upcoming.length} upcoming competitions
                </Link>
              </p>
            )}
          </div>
        )}

        {past.length > 0 && (
          <div className="mt-10">
            <h3 className="text-[22px] font-bold italic leading-tight text-night">Recent results</h3>
            <ul className={cn(CARD_GRID, 'mt-4')}>
              {past.map((f) => (
                <li key={f.id}>
                  <FixtureCard f={f} action="See the results" />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
