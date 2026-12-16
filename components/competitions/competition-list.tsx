import { CARD_GRID, CompetitionCard } from '@/components/competitions/competition-card'
import { type CompetitionStatus, formatMonth } from '@/lib/competitions'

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

/** Competitions as cards, grouped under month headings. */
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
    <div className="grid gap-8">
      {[...groups].map(([month, rows]) => (
        <div key={month}>
          <h4 className="pb-3 text-[15px] font-semibold text-muted-foreground">{month}</h4>
          <ul className={CARD_GRID}>
            {rows.map((c) => (
              <li key={c.id}>
                <CompetitionCard
                  href={`${basePath}/${c.id}`}
                  name={c.name}
                  startsAt={c.starts_at}
                  endsAt={c.ends_at}
                  timeZone={c.timezone}
                  place={[c.venue_name, c.city].filter(Boolean).join(', ')}
                  countryCode={c.country_code}
                  bannerPath={c.banner_path}
                  status={c.status}
                  showStatus={!publicView}
                  action={publicView ? 'Start lists and results' : 'Open competition'}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
