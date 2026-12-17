import { ChevronRight, MapPin } from 'lucide-react'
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
  /** Live: the night card with the name over the banner and the timing beam. A string adds the day, e.g. "Day 2 of 3". */
  live?: string | true
  /** The line at the foot of the card, in the voice of what happens next. */
  action: string
  priority?: boolean
}

/** The grid every competition list uses: as many cards per row as fit at 18rem each. */
export const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-5'

const MEDIA_SIZES = '(min-width: 1152px) 360px, (min-width: 640px) 45vw, 100vw'
const LANES = 'repeating-linear-gradient(180deg, rgb(255 255 255 / .26) 0 2px, transparent 2px 24px)'

/** The banner, or, without one, the track in sprint blue with white lane lines and the mark. */
function Media({ bannerPath, priority, cancelled, mark = true }: { bannerPath?: string | null; priority?: boolean; cancelled: boolean; mark?: boolean }) {
  return bannerPath ? (
    <Image
      src={bannerUrl(bannerPath)}
      alt=""
      fill
      sizes={MEDIA_SIZES}
      priority={priority}
      className={cn(
        'object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100',
        cancelled && 'grayscale',
      )}
    />
  ) : (
    <>
      <span aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: LANES }} />
      {mark && <Image src="/brand/edgetime-mark-white.png" alt="" width={88} height={88} className="absolute bottom-3 right-4 h-auto w-[4.5rem] opacity-90" />}
    </>
  )
}

const NAME = 'font-display text-[24px] font-bold italic leading-[1.02] tracking-[-0.01em] text-balance'

/**
 * One competition as a card. The start date reads like a lane number: a big condensed numeral beside a sprint lane
 * line, then the name in the condensed italic, the place and the dates. Live meets turn night, carry the name over
 * the banner and a timing beam crossing the lanes. The whole card is one link.
 */
export function CompetitionCard({
  href, name, startsAt, endsAt, timeZone, place, countryCode, bannerPath, organization, status, showStatus, live, action, priority,
}: CompetitionCardProps) {
  const span = { startsAt, endsAt, timeZone }
  const cancelled = status === 'cancelled'
  const where = (dark: boolean) => (
    <span className={cn('flex min-w-0 items-start gap-1.5 text-[15px] leading-snug', dark ? 'text-line/75' : 'text-muted-foreground')}>
      {countryCode ? (
        <Flag code={countryCode} className={cn('mt-[0.3em]', dark && 'shadow-[0_0_0_1px_rgb(255_255_255/0.3)]')} />
      ) : (
        <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      )}
      <span className="line-clamp-2">{place || 'Venue to be announced'}</span>
    </span>
  )

  if (live) {
    return (
      <Link
        href={href}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-night bg-night text-line transition-shadow duration-200 hover:shadow-[0_22px_40px_-24px_rgba(12,30,48,.95)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint-deep"
      >
        <span className="relative flex aspect-[16/10] flex-col justify-end overflow-hidden bg-sprint-deep p-4">
          <Media bannerPath={bannerPath} priority={priority} cancelled={false} mark={false} />
          <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-night from-10% via-night/85 via-45% to-night/15" />
          <span className="live-glow absolute right-3 top-3 flex items-center gap-2 rounded-full bg-live py-1 pl-2.5 pr-3 text-[14px] font-bold text-white">
            <span aria-hidden="true" className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75 motion-reduce:hidden" />
              <span className="relative inline-flex size-2.5 rounded-full bg-white shadow-[0_0_8px_2px_rgb(255_255_255/0.8)]" />
            </span>
            Live
          </span>
          <span className="relative">
            {typeof live === 'string' && <span className="font-display text-[16px] font-semibold text-amber">{live}</span>}
            <span className={cn(NAME, 'mt-0.5 line-clamp-3 block text-[28px] text-white [text-shadow:0_1px_12px_rgb(12_30_48/0.9)]')}>{name}</span>
          </span>
        </span>

        {/* The lanes and the timing beam: decoration that says "racing now". */}
        <span aria-hidden="true" className="relative block h-3 overflow-hidden bg-sprint-deep" style={{ backgroundImage: 'repeating-linear-gradient(180deg, rgb(255 255 255 / .35) 0 1px, transparent 1px 4px)' }}>
          <span className="live-beam absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-amber to-transparent" />
        </span>

        <span className="flex flex-1 flex-col gap-1 px-4 pb-4 pt-3.5">
          {where(true)}
          <span className="text-[15px] text-line/75">
            {dateSpan(span)}
            {organization && <span className="block truncate">Organized by {organization}</span>}
          </span>
          <span className="mt-auto flex items-center justify-between border-t border-line/15 pt-3 text-[15px] font-semibold text-amber">
            <span className="underline-offset-4 group-hover:underline">{action}</span>
            <ChevronRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </span>
      </Link>
    )
  }

  const { day, month } = startDayMonth(span)
  const year = new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone }).format(new Date(startsAt))

  return (
    <Link
      href={href}
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-line transition-[border-color,box-shadow] duration-200 hover:border-sprint-deep hover:shadow-[0_18px_34px_-26px_rgba(12,30,48,.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint-deep',
        cancelled && 'opacity-80',
      )}
    >
      <span className="relative block aspect-[2/1] overflow-hidden bg-sprint-deep">
        <Media bannerPath={bannerPath} priority={priority} cancelled={cancelled} />
        {cancelled ? (
          <span className="absolute right-3 top-3 rounded-full bg-line px-3 py-1 text-[14px] font-bold text-destructive">Cancelled</span>
        ) : showStatus ? (
          <CompetitionStatusLabel status={status} className="absolute right-3 top-3 rounded-full bg-line px-3 py-1 text-[14px]" />
        ) : null}
      </span>

      <span className="flex flex-1 gap-4 px-4 pb-4 pt-4">
        {/* The start date as a lane number. */}
        <span aria-hidden="true" className="flex w-12 shrink-0 flex-col items-center border-r-[3px] border-sprint pr-3 leading-none">
          <span className="font-display text-[40px] font-extrabold tabular-nums text-night">{day}</span>
          <span className="mt-1 text-[14px] font-semibold text-night">{month}</span>
          <span className="mt-0.5 text-[12px] font-medium tabular-nums text-muted-foreground">{year}</span>
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className={cn(NAME, 'line-clamp-2 text-night', cancelled && 'line-through decoration-2')}>{name}</span>
          {where(false)}
          <span className="text-[15px] text-muted-foreground">
            {dateSpan(span)}
            {organization && <span className="block truncate">Organized by {organization}</span>}
          </span>
          <span className="mt-auto flex items-center justify-between pt-2 text-[15px] font-semibold text-sprint-deep">
            <span className="underline-offset-4 group-hover:underline">{action}</span>
            <ChevronRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </span>
      </span>
    </Link>
  )
}
