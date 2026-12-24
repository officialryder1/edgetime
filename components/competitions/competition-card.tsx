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
  status: CompetitionStatus
  /** The line at the foot of the card, in the voice of what happens next. */
  action: string
}

/** The grid every competition list uses: as many cards per row as fit at 18rem each. */
export const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-5'

const MEDIA_SIZES = '(min-width: 1152px) 360px, (min-width: 640px) 45vw, 100vw'
const LANES = 'repeating-linear-gradient(180deg, rgb(255 255 255 / .26) 0 2px, transparent 2px 24px)'

/** The banner, or, without one, the track in sprint blue with white lane lines and the mark. */
function Media({ bannerPath, cancelled }: { bannerPath?: string | null; cancelled: boolean }) {
  return bannerPath ? (
    <Image
      src={bannerUrl(bannerPath)}
      alt=""
      fill
      sizes={MEDIA_SIZES}
      className={cn(
        'object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100',
        cancelled && 'grayscale',
      )}
    />
  ) : (
    <>
      <span aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: LANES }} />
      <Image src="/brand/edgetime-mark-white.png" alt="" width={88} height={88} className="absolute bottom-3 right-4 h-auto w-[4.5rem] opacity-90" />
    </>
  )
}

const NAME = 'font-display text-[24px] font-bold italic leading-[1.02] tracking-[-0.01em] text-balance'

/**
 * One competition as a card. The start date reads like a lane number: a big condensed numeral beside a sprint lane
 * line, then the name in the condensed italic, the place and the dates. The whole card is one
 * link. The public site lists meets as rows instead (meet-list.tsx).
 */
export function CompetitionCard({
  href, name, startsAt, endsAt, timeZone, place, countryCode, bannerPath, status, action,
}: CompetitionCardProps) {
  const span = { startsAt, endsAt, timeZone }
  const cancelled = status === 'cancelled'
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
        <Media bannerPath={bannerPath} cancelled={cancelled} />
        {cancelled ? (
          <span className="absolute right-3 top-3 rounded-full bg-line px-3 py-1 text-[14px] font-bold text-destructive">Cancelled</span>
        ) : (
          <CompetitionStatusLabel status={status} className="absolute right-3 top-3 rounded-full bg-line px-3 py-1 text-[14px]" />
        )}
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
          <span className="flex min-w-0 items-start gap-1.5 text-[15px] leading-snug text-muted-foreground">
            {countryCode ? <Flag code={countryCode} className="mt-[0.3em]" /> : <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
            <span className="line-clamp-2">{place || 'Venue to be announced'}</span>
          </span>
          <span className="text-[15px] text-muted-foreground">
            {dateSpan(span)}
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
