import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CompetitionList } from '@/components/competitions/competition-list'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { requireViewer } from '@/lib/auth/session'
import { STATUS_LABEL, type CompetitionStatus } from '@/lib/competitions'
import { loadConsole } from '@/lib/console'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Competitions — EdgeTime' }

const STATUSES = Object.keys(STATUS_LABEL) as CompetitionStatus[]
const yearOf = (iso: string, tz: string) => new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: tz }).format(new Date(iso))

/** Every competition the person runs, newest first, with search and filters. Opening one makes it the current one. */
export default async function CompetitionsPage({ searchParams }: PageProps<'/competitions'>) {
  await requireViewer('/competitions')
  const [query, { competitions, organizations, isPlatformAdmin, deskOnly }] = await Promise.all([searchParams, loadConsole()])
  // A call room or event official with one meet goes straight to it.
  if (deskOnly && competitions.length === 1) redirect(`/competitions/${competitions[0]!.id}/check-in`)
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : ''
  const status = typeof query.status === 'string' && (STATUSES as string[]).includes(query.status) ? query.status : ''
  const years = [...new Set(competitions.map((c) => yearOf(c.starts_at, c.timezone)))]
  const year = typeof query.year === 'string' && years.includes(query.year) ? query.year : ''

  const shown = competitions.filter(
    (c) =>
      (!q || `${c.name}\n${c.searchNames}`.toLowerCase().includes(q.toLowerCase()) || (c.city ?? '').toLowerCase().includes(q.toLowerCase())) &&
      (!status || c.status === status) &&
      (!year || yearOf(c.starts_at, c.timezone) === year),
  )
  const filtered = Boolean(q || status || year)
  const canCreate = isPlatformAdmin || organizations.some((o) => o.isAdmin)
  const byYear = new Map<string, typeof shown>()
  for (const c of shown) {
    const y = yearOf(c.starts_at, c.timezone)
    byYear.set(y, [...(byYear.get(y) ?? []), c])
  }

  const showFilters = competitions.length >= 5 || filtered

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeading title="Competitions">
          {deskOnly ? 'The meets you are an official at. Open one to start.' : 'Every meet your organization runs. Open one to set it up, take entries and post results.'}
        </PageHeading>
        {canCreate && (
          <Button asChild>
            <Link href="/competitions/new">Create a competition</Link>
          </Button>
        )}
      </div>

      {/* Search and filters only earn their space once there are enough meets to look through. */}
      <div className={cn('mt-8 grid gap-8', showFilters && 'lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12')}>
        {showFilters && (
          <form method="get" className="grid content-start gap-3 lg:sticky lg:top-8" role="search" aria-label="Filter competitions">
            <label className="grid gap-1.5">
              <span className="text-[15px] font-semibold">Search</span>
              <Input name="q" defaultValue={q} placeholder="Name or city" />
            </label>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <label className="grid gap-1.5">
                <span className="text-[15px] font-semibold">Season</span>
                <Select name="year" defaultValue={year}>
                  <option value="">All</option>
                  {years.map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </Select>
              </label>
              <label className="grid gap-1.5">
                <span className="text-[15px] font-semibold">Status</span>
                <Select name="status" defaultValue={status}>
                  <option value="">All</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <div className="flex items-center gap-4">
              <Button type="submit" variant="outline">
                Filter
              </Button>
              {filtered && (
                <Link href="/competitions" className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Clear filters
                </Link>
              )}
            </div>
          </form>
        )}

        <section aria-label="Competitions">
          {competitions.length === 0 ? (
            <div className="max-w-[60ch]">
              <p className="text-[17px] text-night">You do not run any competitions yet.</p>
              <p className="mt-2 text-muted-foreground">
                {canCreate ? (
                  <>
                    <Link href="/competitions/new" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                      Create your first competition
                    </Link>
                    , or ask your organization to add you to one it runs.
                  </>
                ) : organizations.length ? (
                  'Ask an admin of your organization to create one, or to make you its manager.'
                ) : (
                  <>
                    <Link href="/organizations/new" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                      Register your organization
                    </Link>{' '}
                    to create competitions, or accept an invitation from one.
                  </>
                )}
              </p>
            </div>
          ) : shown.length === 0 ? (
            <p className="text-muted-foreground">
              No competition matches these filters.{' '}
              <Link href="/competitions" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                Clear filters
              </Link>
            </p>
          ) : (
            <div className="grid gap-10">
              {[...byYear].map(([y, items]) => (
                <div key={y}>
                  <h2 className="mb-3 font-display text-[28px] font-bold italic leading-none text-night tabular-nums">{y}</h2>
                  <CompetitionList items={items} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
