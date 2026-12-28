import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { Input } from '@/components/ui/input'
import { GenderText } from '@/components/ui/gender-text'
import { Avatar } from '@/components/ui/avatar'
import { allRows } from '@/lib/all-rows'
import { eventFor } from '@/lib/events'
import { participantList, type Entered } from '@/lib/participants'
import { eventAthleteSex, nameColor } from '@/lib/athletes'
import { cn } from '@/lib/utils'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/participants'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: participants — EdgeTime` : 'Participants — EdgeTime' }
}

function Events({ list }: { list: Entered[] }) {
  return (
    <span className="text-[15px] text-muted-foreground">
      {list.map((e, i) => (
        <span key={i}>
          {i > 0 && '; '}
          <span className={e.scratched ? 'line-through' : undefined}><GenderText>{e.event}</GenderText></span>
          {e.scratched && <span className="ml-1 font-semibold text-night">(scratched)</span>}
        </span>
      ))}
    </span>
  )
}

/** Everyone entered, searchable by athlete, club, relay team or runner, with their bib and events. */
export default async function PublicParticipantsPage({ params, searchParams }: PageProps<'/results/[id]/participants'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const loaded = await loadPublicCompetition(id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const q = typeof query.q === 'string' ? query.q.slice(0, 80) : ''

  const [rows, { data: eventRows }] = await Promise.all([
    allRows((from, to) => supabase.rpc('public_competition_participants', { p_competition: c.id }).order('entry_id').range(from, to)),
    supabase.from('competition_events').select('id, sex, age_groups(name), event_definitions(name)').eq('competition_id', c.id).throwOnError(),
  ])
  const labels = new Map((eventRows ?? []).map((e) => [e.id, `${e.event_definitions?.name ?? 'Event'}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`]))
  const sexOf = new Map((eventRows ?? []).map((e) => [e.id, e.sex]))
  const colorOf = (eventId: string) => nameColor(eventAthleteSex(sexOf.get(eventId)))
  // A display choice only: the organizer hides withdrawals from this list.
  const shown = c.hide_scratched ? rows.filter((r) => !r.scratched) : rows
  // shortcut: one page, filtered here; add paging in the database once a meet has thousands of entries.
  const all = participantList(shown, (eventId) => labels.get(eventId) ?? 'Event')
  const { athletes, teams } = q ? participantList(shown, (eventId) => labels.get(eventId) ?? 'Event', q) : all

  if (all.athletes.length === 0 && all.teams.length === 0) {
    return <p className="mt-10 max-w-[60ch] text-[17px] text-muted-foreground">Nobody is entered yet. Entries show here once the organizers accept them.</p>
  }

  return (
    <div className="mt-8">
      <form role="search" className="flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">
          Search by athlete, club, relay team or runner
        </label>
        <Input id="q" name="q" type="search" defaultValue={q} placeholder="Athlete, club, relay team or runner" maxLength={80} />
        <Button type="submit" size="lg">
          Search
        </Button>
      </form>
      {q && (
        <p className="mt-3 text-[15px] text-muted-foreground" aria-live="polite">
          {athletes.length + teams.length === 0 ? `Nobody matches “${q}”.` : `Showing matches for “${q}”.`}{' '}
          <Link href={`/results/${c.id}/participants`} className="font-medium text-sprint-deep underline underline-offset-4">
            Show everyone
          </Link>
        </p>
      )}

      {athletes.length > 0 && (
        <section aria-labelledby="athletes" className="mt-8">
          <h2 id="athletes" className="flex items-baseline justify-between border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
            Athletes
            <span className="text-[15px] font-semibold not-italic text-muted-foreground tabular-nums">{athletes.length}</span>
          </h2>
          <ul className="divide-y divide-border border-b border-border">
            {athletes.map((a) => (
              <li key={a.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 py-3 md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1.2fr)] md:items-center">
                <span className="font-display text-[22px] font-bold leading-none tabular-nums text-night">
                  {a.bib ?? <span className="text-muted-foreground" aria-label="No bib yet">–</span>}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-semibold text-night">
                    <Avatar name={a.name} className="size-8 text-[13px]" />
                    <Flag code={a.countryCode} />
                    <span className={cn('truncate', nameColor(a.sex))}>{a.name}</span>
                  </span>
                  <span className="block truncate text-[15px] text-muted-foreground">{a.club ?? 'No club'}</span>
                </span>
                <span className="col-start-2 md:col-start-auto">
                  <Events list={a.events} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {teams.length > 0 && (
        <section aria-labelledby="teams" className="mt-10">
          <h2 id="teams" className="flex items-baseline justify-between border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
            Relay teams
            <span className="text-[15px] font-semibold not-italic text-muted-foreground tabular-nums">{teams.length}</span>
          </h2>
          <ul className="divide-y divide-border border-b border-border">
            {teams.map((t) => (
              <li key={t.id} className="grid gap-x-4 gap-y-1 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-baseline">
                <span className="min-w-0">
                  <span className="block font-semibold text-night">{t.name}</span>
                  <span className="block text-[15px] text-muted-foreground">
                    <span className={t.runners ? colorOf(t.eventId) : undefined}>{t.runners ?? 'Runners to be confirmed'}</span>
                  </span>
                </span>
                <Events list={[t]} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
