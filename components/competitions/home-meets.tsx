'use client'

import { MapPin } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MeetPicture } from '@/components/competitions/meet-list'
import { Flag } from '@/components/ui/flag'
import { countdown, dayOf, isOn, splitMeets } from '@/lib/fixture-dates'
import type { Fixture } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

const UPCOMING = 8
const HIGHLIGHTS = 6

/** A meet with its dates written out on the server, so the server and the browser never word them differently. */
export type HomeMeet = Fixture & { dates: string }

/**
 * The front page: upcoming meets counting down in two columns, and finished ones beside them. The clock runs in the
 * browser, so a meet moves from Upcoming to the top of Highlights the moment it finishes.
 */
export function HomeMeets({ meets, renderedAt }: { meets: HomeMeet[]; renderedAt: string }) {
  const [now, setNow] = useState(() => new Date(renderedAt))
  useEffect(() => {
    const tick = () => setNow(new Date())
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [])
  const { upcoming, finished } = splitMeets(meets, now)

  return (
    <div className="grid gap-x-8 gap-y-10 lg:grid-cols-3">
      <section aria-labelledby="upcoming" className="min-w-0 lg:col-span-2">
        <h2 id="upcoming" className="mb-3 text-[24px] font-bold italic leading-tight text-night">
          Upcoming
        </h2>
        {upcoming.length === 0 ? (
          <p className="rounded-md border border-border bg-line px-5 py-6 text-muted-foreground">
            No meets are coming up yet. New ones appear here as soon as an organizer publishes them.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {upcoming.slice(0, UPCOMING).map((f) => (
              <li key={f.id} className="min-w-0">
                <UpcomingCard f={f} now={now} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {finished.length > 0 && (
        <section aria-labelledby="highlights" className="min-w-0">
          <h2 id="highlights" className="mb-3 text-[24px] font-bold italic leading-tight text-night">
            Highlights
          </h2>
          <ul className="divide-y divide-border rounded-md border border-border bg-line px-4 py-1">
            {finished.slice(0, HIGHLIGHTS).map((f) => (
              <li key={f.id}>
                <Link href={`/results/${f.id}`} className="group flex items-center gap-3 py-3 focus-visible:outline-2 focus-visible:outline-sprint-deep">
                  <MeetPicture f={f} className="h-14 w-20 shrink-0" sizes="80px" />
                  <Details f={f} finished />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function UpcomingCard({ f, now }: { f: HomeMeet; now: Date }) {
  const live = isOn(f, now)
  const day = live ? dayOf(f, now) : null
  return (
    <Link
      href={`/results/${f.id}`}
      className="group flex h-full items-center gap-4 overflow-hidden rounded-md border border-border bg-line p-3 focus-visible:outline-2 focus-visible:outline-sprint-deep sm:block sm:p-0"
    >
      <MeetPicture f={f} className="h-24 w-24 shrink-0 sm:aspect-[2/1] sm:h-auto sm:w-full sm:rounded-none" sizes="(min-width: 640px) 380px, 96px" />
      <span className="block min-w-0 flex-1 sm:p-4">
        {live ? (
          <span className="mb-1.5 inline-block rounded-full bg-live px-2.5 py-0.5 text-[14px] font-bold text-white">Live{day && `, ${day.toLowerCase()}`}</span>
        ) : (
          <span role="timer" className="mb-1.5 inline-block rounded-full bg-ice px-2.5 py-0.5 text-[14px] font-bold tabular-nums text-sprint-deep">
            {countdown(f, now)}
          </span>
        )}
        <Details f={f} />
      </span>
    </Link>
  )
}

function Details({ f, finished }: { f: HomeMeet; finished?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="block text-[14px] font-semibold text-muted-foreground">
        {finished && 'Finished, '}
        {f.dates}
      </span>
      <span
        className={cn(
          'mt-0.5 block break-words font-display font-bold italic text-night underline-offset-4 group-hover:underline',
          finished ? 'text-[18px] leading-[1.15]' : 'text-[21px] leading-[1.15]',
        )}
      >
        {f.name}
      </span>
      <span className="mt-1 flex items-start gap-1.5 text-[14px] leading-snug text-muted-foreground">
        {f.countryCode ? <Flag code={f.countryCode} className="mt-[0.3em]" /> : <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
        {f.place || 'Venue to be announced'}
      </span>
    </span>
  )
}
