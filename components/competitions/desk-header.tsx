import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import type { DeskPath } from '@/lib/competition-roles'
import { formatCompetitionDay } from '@/lib/competitions'
import { cn } from '@/lib/utils'

const LABEL: Record<DeskPath, string> = { '/check-in': '1. Check-in', '/results': '2. Results' }

/** The meet and the one or two pages of an official who works at the call room or at some events. */
export function DeskHeader({ competition: c, desk, current }: { competition: { id: string; name: string; starts_at: string; ends_at: string; timezone: string; venue_name: string | null }; desk: DeskPath[]; current: DeskPath }) {
  return (
    <>
      <PageHeading title={c.name} />
      <p className="mt-2 text-[16px] text-muted-foreground">
        {[...new Set([formatCompetitionDay(c.starts_at, c.timezone), formatCompetitionDay(c.ends_at, c.timezone)])].join(' to ')}
        {c.venue_name && `, ${c.venue_name}`}
      </p>
      {desk.length > 1 && (
        <nav aria-label="Your pages" className="mt-6 grid grid-cols-2 border-b border-border sm:flex">
          {desk.map((path) => (
            <Link
              key={path}
              href={`/competitions/${c.id}${path}`}
              aria-current={path === current ? 'page' : undefined}
              className={cn(
                '-mb-px flex min-h-12 items-center justify-center border-b-[3px] px-5 text-[17px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40',
                path === current ? 'border-sprint text-night' : 'border-transparent text-muted-foreground hover:text-night',
              )}
            >
              {LABEL[path]}
            </Link>
          ))}
        </nav>
      )}
    </>
  )
}
