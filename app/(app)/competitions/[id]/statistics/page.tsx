import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setScoreBy, setStandings } from '@/app/(app)/competitions/scoring-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PointsForm } from '@/components/competitions/points-form'
import { MedalDays, TeamNumbersTable } from '@/components/competitions/meet-numbers'
import { StatisticsViews } from '@/components/competitions/statistics-views'
import { StandingsView } from '@/components/results/standings'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { allRows } from '@/lib/all-rows'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay } from '@/lib/competitions'
import { eventFor } from '@/lib/events'
import { dayNumber, localDate } from '@/lib/fixture-dates'
import { buildStandings, medalsByDay, ordinal, teamNumbers, type TeamEntry } from '@/lib/scoring'
import { loadScoring } from '@/lib/standings'

export const metadata: Metadata = { title: 'Statistics — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'medals-on': { tone: 'success', text: 'The medal table is on. It shows on the public Standings tab.' },
  'medals-off': { tone: 'success', text: 'The medal table is off. The public no longer sees it.' },
  'points-on': { tone: 'success', text: 'Athlete points are on. They show on the public Standings tab.' },
  'points-off': { tone: 'success', text: 'Athlete points are off. The public no longer sees them; your points per place are kept.' },
  'by-clubs': { tone: 'success', text: 'The medal table now counts athletes’ clubs.' },
  'by-teams': { tone: 'success', text: 'The medal table now counts the meet’s teams from the Teams tab.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

export default async function StatisticsPage({ params, searchParams }: PageProps<'/competitions/[id]/statistics'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/statistics`)
  if (!isStaff) notFound()

  const entries = () => supabase.from('entries').select('id', { count: 'exact', head: true }).eq('competition_id', c.id)
  const [{ data: setting }, { data: events }, { count: entered }, { count: scratched }, { count: waiting }, { data: progress }, scoring, entryRows, members] = await Promise.all([
    supabase.from('competitions').select('scoring_points, medal_table, athlete_points, score_by').eq('id', c.id).maybeSingle(),
    supabase.from('competition_events').select('id, sex, event_definitions(name), age_groups(name), event_rounds(id, part, starts_at)').eq('competition_id', c.id),
    entries().eq('status', 'entered'),
    entries().eq('status', 'scratched'),
    supabase.from('registrations').select('id', { count: 'exact', head: true }).eq('competition_id', c.id).eq('status', 'pending'),
    supabase.rpc('public_round_progress', { p_competition: c.id }),
    loadScoring(supabase, c.id),
    allRows((from, to) =>
      supabase
        .from('entries')
        .select('id, competition_event_id, team_name, athlete_id, athletes(clubs(name)), relay_members(leg, athlete_id, athletes(clubs(name)))')
        .eq('competition_id', c.id)
        .eq('status', 'entered')
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) => supabase.from('team_members').select('athlete_id, competition_teams(name)').eq('competition_id', c.id).order('athlete_id').range(from, to)),
  ])
  // As on the Overview: the overall points of a decathlon need no start list, so only its events count.
  const rounds = new Set((events ?? []).flatMap((e) => (e.event_rounds.some((r) => r.part !== null) ? e.event_rounds.filter((r) => r.part !== null) : e.event_rounds)).map((r) => r.id))
  const withLists = (progress ?? []).filter((p) => rounds.has(p.event_round_id) && p.heats > 0)
  const numbers = [
    { label: 'Events', value: String(events?.length ?? 0) },
    { label: 'Entries', value: String(entered ?? 0) },
    { label: 'Scratched', value: String(scratched ?? 0) },
    { label: 'Requests waiting', value: String(waiting ?? 0) },
    { label: 'Rounds with a start list', value: `${withLists.length} of ${rounds.size}` },
    { label: 'Rounds with official results', value: `${withLists.filter((p) => p.official === p.heats).length} of ${rounds.size}` },
  ]
  const byTeams = setting?.score_by === 'teams'
  const points = setting?.scoring_points ?? []
  const medals = setting?.medal_table ?? false
  const athletePoints = setting?.athlete_points ?? false
  const standings = medals || athletePoints ? buildStandings(scoring, athletePoints ? points : []) : null

  // Whom each entry counts for, as competition_scoring decides it: a relay for the one club or team all its runners share.
  const meetTeam = new Map(members.map((m) => [m.athlete_id, m.competition_teams?.name ?? null]))
  const teamEntries: TeamEntry[] = entryRows.map((e) => {
    const runners = e.relay_members.filter((m) => m.leg <= 4)
    const people = e.athlete_id ? [{ athlete_id: e.athlete_id, athletes: e.athletes }] : runners
    const names = new Set(people.map((p) => (byTeams ? meetTeam.get(p.athlete_id) : p.athletes?.clubs?.name) ?? null))
    const shared = names.size === 1 ? [...names][0]! : null
    return { entryId: e.id, eventId: e.competition_event_id, team: shared ?? (byTeams || e.athlete_id ? null : e.team_name), athleteIds: people.map((p) => p.athlete_id) }
  })
  const perTeam = teamNumbers(teamEntries, scoring)
  // With meet teams competition_scoring leaves a relay's own name out, but a winner needs one here.
  const relayName = new Map(entryRows.map((e) => [e.id, e.team_name]))
  const roundInfo = new Map((events ?? []).flatMap((e) => e.event_rounds.map((r) => [r.id, { label: `${e.event_definitions?.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`, startsAt: r.starts_at }] as const)))
  const firstDay = dayNumber(localDate(c.starts_at, c.timezone))
  const days = medalsByDay(scoring, (roundId) => {
    const at = roundInfo.get(roundId)?.startsAt
    return at ? dayNumber(localDate(at, c.timezone)) - firstDay + 1 : null
  }).map((d) => {
    const at = d.finals.map((f) => roundInfo.get(f.roundId)?.startsAt).find(Boolean)
    return { ...d, date: at ? formatCompetitionDay(at, c.timezone) : null, finals: d.finals.map((f) => ({
      ...f,
      label: roundInfo.get(f.roundId)?.label ?? '',
      medals: f.medals.map((m) => ({ ...m, team_name: m.team_name ?? relayName.get(m.entry_id) ?? null })),
    })) }
  })
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined
  const table = typeof query.table === 'string' ? query.table : undefined

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="statistics" staff={isStaff} manage={canManage} />
      <StatisticsViews id={c.id} current="numbers" />

      <section aria-labelledby="numbers" className="mt-8">
        <h2 id="numbers" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
          The meet in numbers
        </h2>
        <dl className="mt-2 grid gap-x-12 sm:grid-cols-2">
          {numbers.map((n) => (
            <div key={n.label} className="flex items-baseline justify-between gap-4 border-b border-border py-2.5">
              <dt className="text-[15px] text-muted-foreground">{n.label}</dt>
              <dd className="font-display text-[20px] font-bold tabular-nums text-night">{n.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <TeamNumbersTable rows={perTeam} byTeams={byTeams} />

      <Part id="medal-table" title="Medal table" part="medals" on={medals} competitionId={c.id} canManage={canManage}>
        Gold, silver and bronze follow the places in each event’s final, once it is official.
      </Part>
      {medals && (
        <div className="mt-5 border-l-[3px] border-border pl-4">
          <h3 className="text-[17px] font-semibold text-night">Medals go to: {byTeams ? 'the meet’s teams' : 'clubs'}</h3>
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
            {byTeams ? (
              <>
                The teams on the{' '}
                <Link href={`/competitions/${c.id}/teams`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Teams tab
                </Link>{' '}
                win the medals. Athletes in no team count for nobody.
              </>
            ) : (
              'Each athlete’s club wins the medal. Use the meet’s own teams instead when athletes compete for their state or school.'
            )}
          </p>
          {canManage && (
            <form action={setScoreBy} className="mt-3">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="score_by" value={byTeams ? 'clubs' : 'teams'} />
              <Button type="submit" variant="outline">
                {byTeams ? 'Count clubs instead' : 'Count the meet’s teams instead'}
              </Button>
            </form>
          )}
        </div>
      )}

      <Part id="athlete-points" title="Athlete points" part="points" on={athletePoints} competitionId={c.id} canManage={canManage}>
        An athlete gets points for their place in each final. Points from all their finals, on every day of the meet, are added up.
      </Part>
      {athletePoints && (
        <div className="mt-5 border-l-[3px] border-border pl-4">
          {canManage ? <PointsForm competitionId={c.id} points={points} /> : <p className="text-[16px] text-night">{points.map((p, i) => `${ordinal(i + 1)} ${p}`).join(', ')}</p>}
        </div>
      )}

      <section aria-label="Standings" className="mt-10">
        {standings && standings.finals > 0 && (
          <p>
            <Link href={`/competitions/${c.id}/statistics/print`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
              Print the standings (PDF)
            </Link>
          </p>
        )}
        {standings ? (
          <StandingsView medals={medals} standings={standings} table={table} basePath={`/competitions/${c.id}/statistics`} />
        ) : (
          <p className="max-w-[60ch] text-[17px] text-muted-foreground">
            Both are off, so the public sees no Standings tab{canManage ? '. Turn one on above.' : '.'}
          </p>
        )}
      </section>

      {medals && days.length > 0 && <MedalDays days={days} chosen={typeof query.day === 'string' ? query.day : undefined} basePath={`/competitions/${c.id}/statistics`} />}
    </main>
  )
}

/** One of the two standings: what it is, whether it is on, and the button that turns it on or off. */
function Part({ id, title, part, on, competitionId, canManage, children }: { id: string; title: string; part: 'medals' | 'points'; on: boolean; competitionId: string; canManage: boolean; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-line px-5 py-4">
      <div className="max-w-[60ch]">
        <h2 id={id} className="text-[20px] font-bold italic text-night">
          {title}: {on ? 'on' : 'off'}
        </h2>
        <p className="mt-1 text-[15px] text-muted-foreground">{children}</p>
      </div>
      {canManage && (
        <form action={setStandings}>
          <input type="hidden" name="competition_id" value={competitionId} />
          <input type="hidden" name="part" value={part} />
          <input type="hidden" name="on" value={String(!on)} />
          <Button type="submit" variant={on ? 'outline' : 'default'} aria-label={`Turn ${title.toLowerCase()} ${on ? 'off' : 'on'}`}>
            Turn {on ? 'off' : 'on'}
          </Button>
        </form>
      )}
    </section>
  )
}
