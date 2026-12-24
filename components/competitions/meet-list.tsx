import { ChevronRight, MapPin } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { Flag } from '@/components/ui/flag'
import { bannerUrl } from '@/lib/banners'
import { dateSpan, dayOf, isOn } from '@/lib/fixture-dates'
import type { Fixture } from '@/lib/fixtures'
import { cn } from '@/lib/utils'

const LANES = 'repeating-linear-gradient(180deg, rgb(255 255 255 / .26) 0 1px, transparent 1px 14px)'

/** Public competitions as a list: picture, date, name and place. The whole row is one link to the meet. */
export function MeetList({ items, now, label }: { items: Fixture[]; now: Date; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-border rounded-md border border-border bg-line px-3 py-1 sm:px-5 sm:py-2">
      {items.map((f) => (
        <li key={f.id}>
          <MeetRow f={f} now={now} />
        </li>
      ))}
    </ul>
  )
}

/** The meet's banner, or the EdgeTime mark on lanes when it has none. */
export function MeetPicture({ f, className, sizes }: { f: Fixture; className: string; sizes: string }) {
  return (
    <span className={cn('relative block overflow-hidden rounded-md bg-sprint-deep', className)}>
      {f.bannerPath ? (
        <Image src={bannerUrl(f.bannerPath)} alt="" fill sizes={sizes} className={cn('object-cover', f.status === 'cancelled' && 'grayscale')} />
      ) : (
        <>
          <span aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: LANES }} />
          <Image src="/brand/edgetime-mark-white.png" alt="" width={56} height={56} className="absolute inset-0 m-auto h-auto w-11 sm:w-14" />
        </>
      )}
    </span>
  )
}

function MeetRow({ f, now }: { f: Fixture; now: Date }) {
  const cancelled = f.status === 'cancelled'
  const live = !cancelled && isOn(f, now)
  const day = live ? dayOf(f, now) : null
  return (
    <Link
      href={`/results/${f.id}`}
      className="group flex items-center gap-4 py-3 focus-visible:outline-2 focus-visible:outline-sprint-deep sm:gap-5 sm:py-4"
    >
      <MeetPicture f={f} className="h-[4.5rem] w-20 shrink-0 self-start sm:h-[5.25rem] sm:w-36" sizes="(min-width: 640px) 144px, 80px" />

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-semibold text-muted-foreground">
          {live && <span className="rounded-full bg-live px-2 py-px text-[13px] font-bold text-white">Live</span>}
          {cancelled && <span className="text-destructive">Cancelled</span>}
          <span>
            {dateSpan(f, true)}
            {day && `, ${day.toLowerCase()}`}
          </span>
        </span>
        <span className={cn('mt-0.5 block font-display text-[21px] font-bold italic leading-[1.08] text-night underline-offset-4 group-hover:underline sm:text-[24px]', cancelled && 'line-through decoration-2')}>
          {f.name}
        </span>
        <span className="mt-1 flex items-start gap-1.5 text-[15px] leading-snug text-muted-foreground">
          {f.countryCode ? <Flag code={f.countryCode} className="mt-[0.3em]" /> : <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
          {f.place || 'Venue to be announced'}
        </span>
      </span>

      <span aria-hidden="true" className="hidden items-center gap-1 text-[15px] font-semibold text-muted-foreground group-hover:text-sprint-deep sm:flex">
        View
        <ChevronRight className="size-5" />
      </span>
    </Link>
  )
}

/** A titled part of a public list; nothing when it is empty. */
export function MeetSection({ title, items, now }: { title: string; items: Fixture[]; now: Date }) {
  if (items.length === 0) return null
  return (
    <section>
      <h2 className="mb-3 text-[24px] font-bold italic leading-tight text-night">{title}</h2>
      <MeetList items={items} now={now} label={title} />
    </section>
  )
}
