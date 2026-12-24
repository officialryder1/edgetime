import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '@/components/site/page-heading'
import { buttonVariants } from '@/components/ui/button'
import { eligibility } from '@/lib/athletes'
import { requireViewer } from '@/lib/auth/session'
import { UUID } from '@/lib/auth/validation'
import { formatCompetitionDay, formatCompetitionTime, zoneName } from '@/lib/competitions'
import { ageDate, compareEvents } from '@/lib/events'
import { SquadForm } from './squad-form'

export const metadata: Metadata = { title: 'Enter your team — EdgeTime' }

/** A coach ticks events for all their athletes and asks for them in one go. One athlete at a time: the Register page. */
export default async function SquadPage({ params }: PageProps<'/register/[id]/squad'>) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const { supabase, user } = await requireViewer(`/register/${id}/squad`)
  const [{ data: c }, { data: eventRows }, { data: mine }, { data: requests }, { data: meetTeams }] = await Promise.all([
    supabase.from('competitions').select('id, name, status, starts_at, entries_close_at, timezone, age_counted, age_date').eq('id', id).maybeSingle(),
    supabase
      .from('competition_events')
      .select('id, sex, age_group_id, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order)')
      .eq('competition_id', id)
      .eq('hidden', false),
    supabase.from('managed_athletes').select('id, first_name, last_name, sex, date_of_birth, country_code').eq('manager_id', user.id).order('last_name').order('first_name'),
    supabase
      .from('registrations')
      .select('competition_event_id, managed_athlete_id, status')
      .eq('competition_id', id)
      .eq('user_id', user.id)
      .not('managed_athlete_id', 'is', null),
    supabase.from('competition_teams').select('id, name, sex').eq('competition_id', id).order('name'),
  ])
  if (!c || c.status === 'draft') notFound()

  const closesAt = c.entries_close_at ?? c.starts_at
  const open = c.status === 'published' && new Date() < new Date(closesAt)
  const ageOnDate = ageDate(c)
  const events = (eventRows ?? []).flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : [])).sort(compareEvents)
  const statusOf = new Map((requests ?? []).map((r) => [`${r.managed_athlete_id}:${r.competition_event_id}`, r.status]))
  const athletes = (mine ?? []).map((a) => ({
    ...a,
    events: events.flatMap((e) => {
      const status = statusOf.get(`${a.id}:${e.id}`) ?? null
      const fits = eligibility(
        { sex: a.sex, dateOfBirth: a.date_of_birth },
        { sex: e.sex, isRelay: e.def.category === 'relay', hasAgeGroup: Boolean(e.age_group_id), minAge: e.age_groups?.min_age ?? null, maxAge: e.age_groups?.max_age ?? null },
        ageOnDate,
      ).ok
      return fits || status ? [{ id: e.id, name: [e.def.name, e.sex === 'mixed' && 'mixed', e.age_groups?.name].filter(Boolean).join(', '), status }] : []
    }),
  }))
  const addAthletes = `/my-athletes?next=/register/${c.id}/squad`

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/register/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {c.name}
        </Link>
      </p>
      <PageHeading title="Enter your team">
        {open
          ? `Tick the events for each athlete, then send them all together. Registration closes ${formatCompetitionDay(closesAt, c.timezone)} at ${formatCompetitionTime(closesAt, c.timezone)} (${zoneName(c.timezone)}).`
          : c.status === 'cancelled'
            ? 'This competition was cancelled.'
            : 'Registration has closed.'}
      </PageHeading>
      {athletes.length === 0 ? (
        <div className="mt-8">
          <p className="text-[17px] text-muted-foreground">You have no athletes on your list yet.</p>
          <Link href={addAthletes} className={buttonVariants({ size: 'lg', className: 'mt-4' })}>
            Add your athletes
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
            Only events that fit each athlete are listed. Relay teams are on the{' '}
            <Link href={`/register/${c.id}#relays`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Register page
            </Link>
            .{' '}
            <Link href={addAthletes} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Add another athlete
            </Link>
          </p>
          <SquadForm competitionId={c.id} open={open} athletes={athletes} teams={meetTeams ?? []} />
        </>
      )}
    </main>
  )
}
