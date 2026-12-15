import Image from 'next/image'
import Link from 'next/link'
import { Flag } from '@/components/ui/flag'
import { bannerUrl } from '@/lib/banners'
import { dateSpan, dayOf } from '@/lib/fixture-dates'
import type { Fixture } from '@/lib/fixtures'

const day = (f: Fixture) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: f.timeZone }).format(new Date(f.startsAt))
const month = (f: Fixture) => new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: f.timeZone }).format(new Date(f.startsAt))

/**
 * The home page's fixtures: meets on right now as dark results-board rows that lead to their live results, then the
 * next ones with the date set large, the way a fixtures card reads. Hidden when nothing is published.
 */
export function Fixtures({ onNow, upcoming, now, bare = false }: { onNow: Fixture[]; upcoming: Fixture[]; now: Date; bare?: boolean }) {
  if (onNow.length === 0 && upcoming.length === 0) return null
  // `bare`: just the lists, for a page that has its own heading (the athlete feed).
  return (
    <section aria-labelledby={bare ? undefined : 'fixtures'} aria-label={bare ? 'Competitions' : undefined} className={bare ? '' : 'border-y border-border bg-line'}>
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
          <ul className={bare ? 'grid gap-3' : 'mt-8 grid gap-3'} aria-label="On now">
            {onNow.map((f) => {
              const count = dayOf(f, now)
              return (
                <li key={f.id}>
                  <Link
                    href={`/results/${f.id}`}
                    className="group relative isolate grid gap-x-6 gap-y-3 overflow-hidden rounded-lg bg-night px-5 py-5 text-line transition-colors hover:bg-[#13304b] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6"
                  >
                    {f.bannerPath && (
                      <>
                        <Image src={bannerUrl(f.bannerPath)} alt="" fill sizes="(min-width: 1152px) 1088px, 100vw" className="-z-20 object-cover" />
                        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/40" />
                      </>
                    )}
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-[14px] font-bold text-amber">
                        <span aria-hidden="true" className="size-2 rounded-full bg-amber" />
                        <span>
                          On now{count && <span className="font-medium text-line/70">, {count.toLowerCase()}</span>}
                        </span>
                      </span>
                      <span className="mt-1.5 block text-[24px] font-bold italic leading-tight sm:text-[28px]">{f.name}</span>
                      <span className="mt-1 flex items-center gap-2 text-[15px] text-line/70">
                        <Flag code={f.countryCode} className="shadow-[0_0_0_1px_rgb(255_255_255/0.3)]" />
                        <span>{[f.place, f.organization && `organized by ${f.organization}`].filter(Boolean).join(', ')}</span>
                      </span>
                    </span>
                    <span className="justify-self-start rounded-md border border-line/30 px-4 py-2 text-[15px] font-semibold group-hover:border-amber group-hover:text-amber sm:justify-self-end">
                      Follow the results
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}

        {upcoming.length > 0 && (
          <div className={bare && onNow.length === 0 ? '' : 'mt-10'}>
            <h3 className={bare && onNow.length === 0 ? 'sr-only' : 'text-[22px] font-bold italic leading-tight text-night'}>Coming up</h3>
            <ul className="mt-3 grid border-t border-border md:grid-cols-2 md:gap-x-10">
              {upcoming.map((f) => (
                <li key={f.id} className="border-b border-border">
                  <Link
                    href={`/results/${f.id}`}
                    className="group grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-4 py-4 hover:bg-ice/50"
                  >
                    <span className="grid justify-items-center leading-none" aria-hidden="true">
                      <span className="font-display text-[32px] font-bold tabular-nums text-night">{day(f)}</span>
                      <span className="mt-1 text-[13px] font-semibold text-muted-foreground">{month(f)}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-night group-hover:text-sprint-deep">{f.name}</span>
                      <span className="flex items-center gap-1.5 text-[15px] text-muted-foreground">
                        <Flag code={f.countryCode} />
                        <span className="truncate">
                          {dateSpan(f)}
                          {f.place && `, ${f.place}`}
                        </span>
                      </span>
                      {f.status === 'cancelled' && <span className="block text-[15px] font-semibold text-destructive">Cancelled</span>}
                    </span>
                    {f.bannerPath ? (
                      <Image src={bannerUrl(f.bannerPath)} alt="" width={64} height={64} className="aspect-square w-14 rounded-md object-cover sm:w-16" />
                    ) : (
                      <span aria-hidden="true" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
