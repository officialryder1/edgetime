import type { Metadata } from 'next'
import { CompetitionList } from '@/components/competitions/competition-list'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Results — EdgeTime',
  description: 'Start lists and results of athletics competitions run on EdgeTime, live on the day.',
}

const COLUMNS = 'id, name, status, starts_at, ends_at, timezone, venue_name, city, country_code, banner_path'

export default async function ResultsIndexPage() {
  const supabase = await createClient()
  const now = new Date().toISOString()
  // Published competitions of verified organizations only; drafts stay in the console even for their organizers.
  const [{ data: current }, { data: past }] = await Promise.all([
    supabase.from('competitions').select(COLUMNS).neq('status', 'draft').not('published_at', 'is', null).gte('ends_at', now).order('starts_at').limit(50),
    supabase.from('competitions').select(COLUMNS).neq('status', 'draft').not('published_at', 'is', null).lt('ends_at', now).order('starts_at', { ascending: false }).limit(50),
  ])

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <h1 className="text-[40px] font-extrabold italic leading-[1.02] tracking-tight sm:text-[52px]">Results</h1>
      <p className="mt-3 max-w-[56ch] text-[17px] text-muted-foreground">
        Start lists and results, heat by heat. Results show as soon as they are in, marked provisional until officials approve
        them.
      </p>

      <section aria-labelledby="now" className="mt-10">
        <h2 id="now" className="border-b-2 border-sprint pb-2 text-[24px] font-bold italic text-night">
          Today and coming up
        </h2>
        <div className="mt-6">
          {current?.length ? (
            <CompetitionList items={current} basePath="/results" publicView />
          ) : (
            <p className="text-muted-foreground">No competitions are coming up yet.</p>
          )}
        </div>
      </section>

      {past && past.length > 0 && (
        <section aria-labelledby="past" className="mt-14">
          <h2 id="past" className="border-b-2 border-sprint pb-2 text-[24px] font-bold italic text-night">
            Past competitions
          </h2>
          <div className="mt-6">
            <CompetitionList items={past} basePath="/results" publicView />
          </div>
        </section>
      )}
    </main>
  )
}
