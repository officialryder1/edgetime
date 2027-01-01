import { EventFacts } from '@/components/competitions/event-facts'
import { GenderText } from '@/components/ui/gender-text'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { CATEGORY_LABEL, ROUND_LABEL, SEX_LABEL, ageDate, ageDayLabel, bornIn, compareEvents, roundOrder } from '@/lib/events'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/events'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: events — EdgeTime` : 'Events — EdgeTime' }
}

/** Every event, who may enter it and its rounds, grouped as a programme reads. */
export default async function PublicEventsPage({ params }: PageProps<'/results/[id]/events'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const tz = c.timezone
  const ageOnDate = ageDate(c)

  const { data: eventRows } = await supabase
    .from('competition_events')
    .select('id, event_code, sex, hurdle_cm, implement_g, race_label, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order, discipline), event_rounds(kind, part, starts_at)')
    .eq('competition_id', c.id)
    .throwOnError()
  const events = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
    .sort(compareEvents)

  if (events.length === 0) {
    return <p className="mt-10 max-w-[60ch] text-[17px] text-muted-foreground">The organizers have not added any events yet.</p>
  }

  const groups = Map.groupBy(events, (e) => e.def.discipline ?? CATEGORY_LABEL[e.def.category])
  return (
    <section aria-labelledby="events" className="mt-8">
      <h2 id="events" className="flex items-baseline justify-between border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
        Events
        <span className="text-[15px] font-semibold not-italic text-muted-foreground tabular-nums">{events.length}</span>
      </h2>
      <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
        Each event is for one gender and age group. {c.age_counted === 'year_end' ? `Age counts on 31 December ${ageOnDate.slice(0, 4)}, as World Athletics rules set it.` : `Age counts on ${ageDayLabel(ageOnDate)}.`}
      </p>
      {[...groups].map(([heading, list]) => (
        <div key={heading} className="mt-6">
          <h3 className="text-[15px] font-semibold text-night/70">{heading}</h3>
          <ul className="mt-1 divide-y divide-border border-y border-border">
            {list.map((e) => {
              const rounds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind) - roundOrder(b.kind))
              const start = rounds.map((r) => r.starts_at).filter((t): t is string => !!t).sort()[0]
              return (
                <li key={e.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] sm:items-baseline">
                  <span className="text-[17px] font-bold text-night">
                    {e.def.name}
                    <EventFacts code={e.event_code} sex={e.sex} ages={e.age_groups} size={e.hurdle_cm ?? e.implement_g} label={e.race_label} />
                  </span>
                  <span className="text-[15px] text-night">
                    <span className="font-semibold"><GenderText>{SEX_LABEL[e.sex]}</GenderText></span>
                    {e.age_groups && `, ${e.age_groups.name}`}
                    {e.age_groups && <span className="block text-muted-foreground">{bornIn(e.age_groups.min_age, e.age_groups.max_age, ageOnDate)}</span>}
                  </span>
                  <span className="text-[15px] text-muted-foreground">
                    {rounds.length > 0 ? rounds.filter((r) => r.part === null).map((r) => ROUND_LABEL[r.kind]).join(', ') : 'Rounds not set yet'}
                    {start && <span className="block">Starts {formatCompetitionDay(start, tz)}, {formatCompetitionTime(start, tz)}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
