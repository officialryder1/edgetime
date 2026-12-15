import Image from 'next/image'
import Link from 'next/link'
import { CompetitionStatusLabel } from '@/components/competitions/competition-status'
import { Flag } from '@/components/ui/flag'
import { bannerUrl } from '@/lib/banners'
import { type CompetitionStatus, dayParts, formatMonth } from '@/lib/competitions'
import { cn } from '@/lib/utils'

export type CompetitionListItem = {
  id: string
  name: string
  status: CompetitionStatus
  starts_at: string
  ends_at: string
  timezone: string
  venue_name: string | null
  city: string | null
  country_code?: string
  banner_path?: string | null
}

/**
 * Competitions grouped under month headings. Each row opens with the day, set large in the
 * display face like a lane number, so the list scans by date the way a fixtures card does.
 */
export function CompetitionList({
  items,
  basePath = '/competitions',
  publicView = false,
}: {
  items: CompetitionListItem[]
  basePath?: string
  /** On public pages every competition is public, so only a cancellation is worth saying. */
  publicView?: boolean
}) {
  const groups = new Map<string, CompetitionListItem[]>()
  for (const item of items) {
    const month = formatMonth(item.starts_at, item.timezone)
    groups.set(month, [...(groups.get(month) ?? []), item])
  }

  return (
    <div className="grid gap-6">
      {[...groups].map(([month, rows]) => (
        <div key={month}>
          <h4 className="pb-1 text-[15px] font-semibold text-muted-foreground">{month}</h4>
          <ul className="divide-y divide-border border-y border-border">
            {rows.map((c) => {
              const { day, weekday } = dayParts(c.starts_at, c.timezone)
              const place = [c.venue_name, c.city].filter(Boolean).join(', ')
              return (
                <li key={c.id}>
                  <Link
                    href={`${basePath}/${c.id}`}
                    className={cn(
                      'group grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 py-3.5 transition-colors hover:bg-ice/60 sm:grid-cols-[3.25rem_minmax(0,1fr)_auto] sm:pr-3',
                      c.banner_path && 'grid-cols-[3.25rem_minmax(0,1fr)_3.5rem] sm:grid-cols-[3.25rem_minmax(0,1fr)_auto_4.5rem]',
                    )}
                  >
                    <span className="grid justify-items-center leading-none" aria-hidden="true">
                      <span className="font-display text-[30px] font-bold tabular-nums text-night">{day}</span>
                      <span className="mt-1 text-[13px] font-medium text-muted-foreground">{weekday}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-night group-hover:text-sprint-deep">{c.name}</span>
                      <span className="sr-only">, {weekday} {day} {month}</span>
                      {(place || c.country_code) && (
                        <span className="flex items-center gap-1.5 text-[15px] text-muted-foreground">
                          <Flag code={c.country_code} />
                          <span className="truncate">{place}</span>
                        </span>
                      )}
                    </span>
                    {(!publicView || c.status === 'cancelled') && (
                      <CompetitionStatusLabel status={c.status} className="col-start-2 row-start-2 text-[15px] sm:col-start-auto sm:row-start-auto" />
                    )}
                    {c.banner_path && (
                      <Image
                        src={bannerUrl(c.banner_path)}
                        alt=""
                        width={72}
                        height={72}
                        className="col-start-3 row-span-2 row-start-1 aspect-square w-14 rounded-md object-cover sm:col-start-4 sm:w-[4.5rem]"
                      />
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
