import type { Metadata } from 'next'
import Link from 'next/link'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { ScheduleBoard, type ScheduleRow } from '@/components/competitions/schedule-board'
import { PageHeading } from '@/components/site/page-heading'
import { FormMessage } from '@/components/ui/field'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, utcToLocal, zoneName } from '@/lib/competitions'
import { ageDate, ageDayLabel, compareEvents, describeAgeRange, roundOrder, scheduleProblems } from '@/lib/events'

export const metadata: Metadata = { title: 'Schedule — EdgeTime' }

export default async function SchedulePage({ params }: PageProps<'/competitions/[id]/schedule'>) {
  const { id } = await params
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/schedule`)
  const tz = c.timezone

  const [{ data: eventRows }, { data: ageGroups }] = await Promise.all([
    supabase
      .from('competition_events')
      .select(
        'id, event_code, sex, hurdle_cm, implement_g, race_label, age_group_id, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order, result_type), entries(status), registrations(status), event_rounds(id, part, part_code, part_definition:event_definitions(name, result_type), kind, title, timing, starts_at, advance_by_place, advance_by_time, heats(id, number, starts_at))',
      )
      .eq('competition_id', c.id),
    supabase.from('age_groups').select('id, name, min_age, max_age').eq('competition_id', c.id).order('sort_order'),
  ])
  const events = [...(eventRows ?? [])].sort(compareEvents)

  const problems = scheduleProblems(
    events.flatMap((e) => e.event_rounds.map((r) => ({ id: r.id, eventId: e.id, kind: r.kind, startsAt: r.starts_at }))),
    c,
  )
  const rows: ScheduleRow[] = events.flatMap((e) => {
    const def = e.event_definitions
    if (!def) return []
    return [...e.event_rounds]
      .sort((a, b) => roundOrder(a.kind, a.part) - roundOrder(b.kind, b.part))
      .map((r) => ({
        id: r.id,
        eventId: e.id,
        code: e.event_code,
        name: def.name,
        title: r.title,
        part: r.part === null ? null : { number: r.part, name: r.part_definition?.name ?? '' },
        overall: r.part === null && e.event_rounds.some((x) => x.part !== null),
        timing: r.timing,
        sex: e.sex,
        ageGroupId: e.age_group_id,
        facts: { code: r.part_code ?? e.event_code, sex: e.sex, ages: e.age_groups, size: e.hurdle_cm ?? e.implement_g, label: e.race_label },
        age: e.age_groups?.name ?? null,
        kind: r.kind,
        ...(r.starts_at ? utcToLocal(r.starts_at, tz) : { date: '', time: '' }),
        day: r.starts_at ? formatCompetitionDay(r.starts_at, tz) : '',
        place: r.advance_by_place,
        byTime: r.advance_by_time,
        entries: e.entries.filter((x) => x.status === 'entered').length,
        waiting: e.registrations.filter((x) => x.status === 'pending').length,
        unit: (r.part_definition ?? def).result_type === 'time' ? ('Heat' as const) : ('Group' as const),
        heats: [...r.heats]
          .sort((a, b) => a.number - b.number)
          .map((h) => ({ id: h.id, number: h.number, time: h.starts_at ? utcToLocal(h.starts_at, tz).time : '' })),
        problems: problems.get(r.id) ?? [],
      }))
  })

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="schedule" staff={isStaff} manage={canManage} />

      {rows.length === 0 ? (
        <p className="mt-10 max-w-[60ch] text-muted-foreground">
          There is nothing to schedule yet.{' '}
          {canManage && (
            <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Add events first.
            </Link>
          )}
        </p>
      ) : (
        <>
          <p className="mt-8 max-w-[65ch] text-muted-foreground">All times are {zoneName(tz)}.</p>
          {problems.size > 0 && (
            <div className="mt-4">
              <FormMessage tone="error">
                {problems.size === 1 ? '1 round needs' : `${problems.size} rounds need`} a look: marked in red below. You can still save and publish; the times
                show publicly as set.
              </FormMessage>
            </div>
          )}
          <ScheduleBoard
            competitionId={c.id}
            rows={rows}
            ages={(ageGroups ?? []).map((g) => ({
              id: g.id,
              name: g.name,
              range: `${describeAgeRange(g.min_age, g.max_age)}${g.min_age !== null || g.max_age !== null ? ` on ${ageDayLabel(ageDate(c))}` : ''}`,
            }))}
            firstDay={utcToLocal(c.starts_at, tz).date}
            canManage={canManage}
            isStaff={isStaff}
          />
        </>
      )}
    </main>
  )
}
