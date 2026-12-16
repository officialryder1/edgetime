import { MapPin } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { CompetitionStatusLabel } from '@/components/competitions/competition-status'
import { Flag } from '@/components/ui/flag'
import { bannerUrl } from '@/lib/banners'
import type { CompetitionStatus } from '@/lib/competitions'
import { dateSpan, startDayMonth } from '@/lib/fixture-dates'
import { cn } from '@/lib/utils'

export type CompetitionCardProps = {
  href: string
  name: string
  startsAt: string
  endsAt: string
  timeZone: string
  place: string
  countryCode?: string | null
  bannerPath?: string | null
  organization?: string | null
  status: CompetitionStatus
  /** Say the status in words (console lists). Public pages only flag a cancellation. */
  showStatus?: boolean
  /** On now: the dark card with a live marker. A string adds the day, e.g. "Day 2 of 3". */
  live?: string | true
  /** The line at the foot of the card, in the voice of what happens next. */
  action: string
  priority?: boolean
}

/** The grid every competition list uses: as many cards per row as fit at 18rem each. */
export const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-5'

const MEDIA_SIZES = '(min-width: 1152px) 360px, (min-width: 640px) 45vw, 100vw'

/**
 * One competition as a card: banner on top (or the track, in lane lines, when there is none), the date set large
 * in a chip, then name, place and what the link does. The whole card is one link.
 */
export function CompetitionCard({
  href, name, startsAt, endsAt, timeZone, place, countryCode, bannerPath, organization, status, showStatus, live, action, priority,
}: CompetitionCardProps) {
  const span = { startsAt, endsAt, timeZone }
  const { day, month } = startDayMonth(span)
  const dark = Boolean(live)
  const cancelled = status === 'cancelled'

  return (
    <Link
      href={href}
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-xl border transition duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        dark
          ? 'border-night bg-night text-line hover:shadow-[0_18px_34px_-22px_rgba(12,30,48,.9)]'
          : 'border-border bg-line hover:border-sprint-deep hover:shadow-[0_18px_34px_-24px_rgba(12,30,48,.45)]',
      )}
    >
      <span className="relative block aspect-[2/1] overflow-hidden bg-sprint-deep">
        {bannerPath ? (
          <Image
            src={bannerUrl(bannerPath)}
            alt=""
            fill
            sizes={MEDIA_SIZES}
            priority={priority}
            className={cn('object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100', cancelled && 'grayscale')}
          />
        ) : (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-0"
              style={{ backgroundImage: 'repeating-linear-gradient(180deg, rgb(255 255 255 / .26) 0 2px, transparent 2px 24px)' }}
            />
            <Image
              src="/brand/edgetime-mark-white.png"
              alt=""
              width={88}
              height={88}
              className="absolute bottom-3 right-4 h-auto w-[4.5rem] opacity-90"
            />
          </>
        )}

        <span aria-hidden="true" className="absolute left-3 top-3 grid min-w-[3.4rem] justify-items-center rounded-lg bg-line px-2.5 py-1.5 leading-none text-night shadow-sm">
          <span className="font-display text-[26px] font-bold tabular-nums">{day}</span>
          <span className="mt-1 text-[13px] font-semibold text-muted-foreground">{month}</span>
        </span>

        {live ? (
          <span className="absolute right-3 top-3 flex items-center gap-2 rounded-full bg-amber px-3 py-1 text-[14px] font-bold text-night">
            <span aria-hidden="true" className="size-2 rounded-full bg-night" />
            On now{typeof live === 'string' && <span className="font-semibold">, {live.toLowerCase()}</span>}
          </span>
        ) : cancelled ? (
          <span className="absolute right-3 top-3 rounded-full bg-line px-3 py-1 text-[14px] font-bold text-destructive">Cancelled</span>
        ) : showStatus ? (
          <CompetitionStatusLabel status={status} className="absolute right-3 top-3 rounded-full bg-line px-3 py-1 text-[14px]" />
        ) : null}
      </span>

      <span className="flex flex-1 flex-col gap-1 px-4 pb-4 pt-3.5">
        <span className="line-clamp-2 text-[20px] font-bold italic leading-snug text-balance">{name}</span>
        <span className={cn('flex items-center gap-1.5 text-[15px]', dark ? 'text-line/75' : 'text-muted-foreground')}>
          {countryCode ? <Flag code={countryCode} className={dark ? 'shadow-[0_0_0_1px_rgb(255_255_255/0.3)]' : undefined} /> : <MapPin aria-hidden="true" className="size-4 shrink-0" />}
          <span className="truncate">{place || 'Venue to be announced'}</span>
        </span>
        <span className={cn('pb-3 text-[15px]', dark ? 'text-line/75' : 'text-muted-foreground')}>
          {dateSpan(span)}
          {organization && <span className="block truncate">Organized by {organization}</span>}
        </span>
        <span
          className={cn(
            'mt-auto border-t pt-3 text-[15px] font-semibold underline-offset-4 group-hover:underline',
            dark ? 'border-line/15 text-amber' : 'border-border text-sprint-deep',
          )}
        >
          {action}
        </span>
      </span>
    </Link>
  )
}
