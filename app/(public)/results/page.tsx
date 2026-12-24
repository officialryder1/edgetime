import type { Metadata } from 'next'
import Link from 'next/link'
import { MeetSearch } from '@/components/competitions/meet-search'
import { MeetSection } from '@/components/competitions/meet-list'
import { PageHeading } from '@/components/site/page-heading'
import { loadFixtures } from '@/lib/fixtures'

export const metadata: Metadata = {
  title: 'Competitions and results — EdgeTime',
  description: 'Start lists and results of athletics competitions run on EdgeTime, live on the day.',
}

export default async function ResultsIndexPage({ searchParams }: PageProps<'/results'>) {
  const query = await searchParams
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 60) : ''
  const now = new Date()
  const { onNow, upcoming, past } = await loadFixtures(now, { limit: 50, pastLimit: 50, q })
  const found = onNow.length + upcoming.length + past.length

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="Competitions and results">
        Start lists and results, heat by heat. Results are marked provisional until officials approve them.
      </PageHeading>
      <div className="mt-6 max-w-2xl">
        <MeetSearch q={q} />
      </div>
      {q && (
        <p role="status" className="mt-4 flex flex-wrap items-center gap-x-4 text-muted-foreground">
          <span className="break-words">
            {found === 0 ? `No competitions match “${q}”. Check the spelling or try the city.` : `${found} ${found === 1 ? 'competition matches' : 'competitions match'} “${q}”.`}
          </span>
          <Link href="/results" className="py-2 font-semibold text-sprint-deep underline-offset-4 hover:underline">
            Show all
          </Link>
        </p>
      )}
      <div className="mt-8 grid gap-10">
        <MeetSection title="On now" items={onNow} now={now} />
        <MeetSection title="Coming up" items={upcoming} now={now} />
        <MeetSection title="Past competitions" items={past} now={now} />
        {!q && found === 0 && <p className="text-muted-foreground">No competitions are published yet.</p>}
      </div>
    </main>
  )
}
