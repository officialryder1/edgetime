import type { Metadata } from 'next'
import { MeetFilters } from '@/components/competitions/meet-filters'
import { MeetSection } from '@/components/competitions/meet-list'
import { findMeets, MEETS_MAX } from '@/lib/fixtures'
import { filtersHref, readFilters } from '@/lib/meet-filters'
import { countryOptions } from '@/lib/orgs'

export const metadata: Metadata = {
  title: 'Competitions and results — EdgeTime',
  description: 'Start lists and results of athletics competitions run on EdgeTime, live on the day.',
}

/** Every public meet, or the ones that pass the filters in the address. */
export default async function ResultsIndexPage({ searchParams }: PageProps<'/results'>) {
  const query = await searchParams
  const filters = readFilters((name) => query[name])
  const filtered = filtersHref(filters) !== '/results'
  const now = new Date()
  const { meets, more } = await findMeets(filters, now)

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <h1 className="sr-only">Competitions and results</h1>
      <MeetFilters value={filters} countries={countryOptions()} />
      <div className="mt-8">
        <p role="status" className="sr-only">
          {meets.length === 1 ? '1 meet' : `${meets.length} meets`}
        </p>
        <MeetSection title={filtered ? 'Search results' : 'All meets'} items={meets} now={now} />
        {meets.length === 0 && (
          <p className="text-muted-foreground">
            {filtered ? 'No meets match. Try other dates or another country, or clear the filters.' : 'No meets are published yet.'}
          </p>
        )}
        {more && <p className="mt-4 text-muted-foreground">These are the first {MEETS_MAX} meets. Choose dates or a country to see others.</p>}
      </div>
    </main>
  )
}
