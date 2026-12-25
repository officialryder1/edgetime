import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { RequestsTable } from '@/components/competitions/requests-table'
import { PageHeading } from '@/components/site/page-heading'
import { listName } from '@/lib/athletes'
import { loadCompetition } from '@/lib/competition-access'
import { compareEvents, eventFor } from '@/lib/events'
import { slugify } from '@/lib/orgs'
import { photoUrls } from '@/lib/photos'
import { standardMet, standardText } from '@/lib/registration-marks'
import type { RequestRow } from '@/lib/requests'
import { formatMark } from '@/lib/results'

export const metadata: Metadata = { title: 'Requests — EdgeTime' }

/** The database returns at most this many rows at a time. */
const PAGE = 1000
/** Ids travel in the address, which has a length limit. */
const IDS = 150

async function inChunks<T>(ids: string[], load: (ids: string[]) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const chunks = Array.from({ length: Math.ceil(ids.length / IDS) }, (_, i) => ids.slice(i * IDS, (i + 1) * IDS))
  return (await Promise.all(chunks.map(load))).flatMap((r) => r.data ?? [])
}

/** Every request to enter, for all events together. Managers only: requests hold athletes' personal details. */
export default async function RequestsPage({ params }: PageProps<'/competitions/[id]/requests'>) {
  const { id } = await params
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/requests`)
  if (!canManage) notFound()

  const load = (from: number) =>
    supabase
      .from('registrations')
      .select('id, user_id, competition_event_id, status, note, created_at, entry_id, team_name, team_members, meet_team_id, pb, sb, seed_mark, managed_athletes(first_name, last_name, sex, date_of_birth, club, country_code), entries(status)')
      .eq('competition_id', c.id)
      .order('created_at')
      .order('id')
      .range(from, from + PAGE - 1)
  const found: NonNullable<Awaited<ReturnType<typeof load>>['data']> = []
  for (;;) {
    const { data, error } = await load(found.length)
    if (error) throw new Error('The requests could not be loaded.')
    found.push(...data)
    if (data.length < PAGE) break
  }

  const selfIds = [...new Set(found.filter((r) => !r.managed_athletes && !r.team_name).map((r) => r.user_id))]
  const runnerIds = [...new Set(found.flatMap((r) => r.team_members ?? []))]
  const [{ data: eventRows }, selves, runners, { data: teams }, photos] = await Promise.all([
    supabase
      .from('competition_events')
      .select('id, sex, entry_standard, age_groups(name, sort_order), event_definitions(name, category, sort_order, result_type, road_race_profile)')
      .eq('competition_id', c.id),
    inChunks(selfIds, (ids) => supabase.from('athlete_profiles').select('user_id, first_name, last_name, sex, date_of_birth, club, country_code').in('user_id', ids)),
    inChunks(runnerIds, (ids) => supabase.from('managed_athletes').select('id, first_name, last_name, sex, club').in('id', ids)),
    supabase.from('competition_teams').select('id, name').eq('competition_id', c.id),
    photoUrls(supabase, selfIds),
  ])
  const events = [...(eventRows ?? [])].sort(compareEvents)
  const order = new Map(events.map((e, i) => [e.id, i]))
  const selfOf = new Map(selves.map((p) => [p.user_id, p]))
  const runnerOf = new Map(runners.map((p) => [p.id, p]))
  const teamOf = new Map((teams ?? []).map((t) => [t.id, t.name]))

  // Made once: a new one for each of a thousand rows takes a second.
  const asked = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: c.timezone })
  const rows = found
    .sort((a, b) => (order.get(a.competition_event_id) ?? 0) - (order.get(b.competition_event_id) ?? 0))
    .flatMap((r): RequestRow[] => {
      const event = events[order.get(r.competition_event_id) ?? -1]
      const def = event?.event_definitions
      if (!event || !def) return []
      const mark = (v: number | null) => (v === null ? null : formatMark(v, def.result_type, { road: def.road_race_profile }))
      const members = (r.team_members ?? []).map((m) => runnerOf.get(m))
      const p = r.team_name ? null : (r.managed_athletes ?? selfOf.get(r.user_id))
      const met = r.team_name ? 'met' : standardMet(event.entry_standard, r.pb, r.sb, def.result_type)
      const name = r.team_name ?? (p ? listName(p.first_name, p.last_name) : 'Name not available')
      return [
        {
          id: r.id,
          status: r.status,
          name,
          sortName: p ? `${p.last_name} ${p.first_name}` : name,
          sex: p?.sex ?? null,
          countryCode: p?.country_code ?? null,
          photo: r.managed_athletes ? null : (photos.get(r.user_id) ?? null),
          born: p?.date_of_birth.slice(0, 4) ?? null,
          club: r.team_name ? (members.find((m) => m?.club)?.club ?? null) : (p?.club ?? null),
          runners: members.map((m) => ({ name: m ? listName(m.first_name, m.last_name) : 'unknown', sex: m?.sex ?? null })),
          byCoach: Boolean(r.team_name || r.managed_athletes),
          team: (r.meet_team_id && teamOf.get(r.meet_team_id)) || null,
          eventId: event.id,
          event: `${def.name}, ${eventFor(event.sex, event.age_groups?.name ?? null)}`,
          pb: mark(r.pb),
          sb: mark(r.sb),
          seed: r.seed_mark,
          below: met === 'met' ? null : `${met === 'none' ? 'No best given' : 'Below the entry standard'} (${standardText(event.entry_standard!, def)})`,
          askedAt: r.created_at,
          asked: asked.format(new Date(r.created_at)),
          note: r.note,
          entry: r.status !== 'accepted' ? null : !r.entry_id ? 'removed' : r.entries?.status === 'scratched' ? 'scratched' : null,
        },
      ]
    })
  const link = 'font-medium text-sprint-deep underline-offset-4 hover:underline'

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className={link}>
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="requests" staff={isStaff} manage={canManage} />
      {rows.length === 0 ? (
        <p className="mt-10 max-w-[60ch] text-muted-foreground">
          Nobody has asked to enter yet. Requests from athletes and coaches show here as soon as they sign up.{' '}
          <Link href={`/competitions/${c.id}/registration`} className={link}>
            See how signing up is set
          </Link>
          , or{' '}
          <Link href={`/competitions/${c.id}/entries`} className={link}>
            enter athletes yourself
          </Link>
          .
        </p>
      ) : (
        <RequestsTable competitionId={c.id} rows={rows} hasStandard={events.some((e) => e.entry_standard !== null)} fileName={`${slugify(c.name)}-requests.csv`} />
      )}
    </main>
  )
}
