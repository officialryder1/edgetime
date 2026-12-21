import type { Metadata } from 'next'
import Link from 'next/link'
import { removeRound } from '@/app/(app)/competitions/program-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { AddRoundForm, RoundEditor } from '@/components/competitions/program-forms'
import { PageHeading } from '@/components/site/page-heading'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime, utcToLocal, zoneName } from '@/lib/competitions'
import { advanceRule, categoryOrder, eventFor, ROUND_LABEL, roundAdvances, roundOrder, scheduleProblems } from '@/lib/events'

export const metadata: Metadata = { title: 'Schedule — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'round-removed': { tone: 'success', text: 'Round removed.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission, or it was the final.' },
}

export default async function SchedulePage({ params, searchParams }: PageProps<'/competitions/[id]/schedule'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/schedule`)
  const tz = c.timezone

  const { data: events } = await supabase
    .from('competition_events')
    .select(
      'id, sex, age_groups(name, sort_order), event_definitions(name, category, sort_order), event_rounds(id, kind, starts_at, advance_by_place, advance_by_time)',
    )
    .eq('competition_id', c.id)

  type Row = {
    roundId: string
    eventId: string
    kind: Parameters<typeof roundAdvances>[0]
    startsAt: string | null
    place: number | null
    byTime: number | null
    eventName: string
    eventFor: string
    eventLabel: string
    sortKey: number[]
  }
  const rows: Row[] = (events ?? []).flatMap((e) => {
    if (!e.event_definitions) return []
    const def = e.event_definitions
    const who = eventFor(e.sex, e.age_groups?.name ?? null)
    return e.event_rounds.map((r) => ({
      roundId: r.id,
      eventId: e.id,
      kind: r.kind,
      startsAt: r.starts_at,
      place: r.advance_by_place,
      byTime: r.advance_by_time,
      eventName: def.name,
      eventFor: who,
      eventLabel: `${def.name}, ${who}`,
      sortKey: [categoryOrder(def.category), def.sort_order, e.age_groups?.sort_order ?? -1, e.sex === 'women' ? 0 : e.sex === 'men' ? 1 : 2, roundOrder(r.kind)],
    }))
  })
  const byKey = (a: Row, b: Row) => {
    for (let i = 0; i < a.sortKey.length; i++) {
      const d = (a.sortKey[i] ?? 0) - (b.sortKey[i] ?? 0)
      if (d) return d
    }
    return 0
  }

  const problems = scheduleProblems(
    rows.map((r) => ({ id: r.roundId, eventId: r.eventId, kind: r.kind, startsAt: r.startsAt })),
    c,
  )
  const timed = rows.filter((r) => r.startsAt).sort((a, b) => a.startsAt!.localeCompare(b.startsAt!) || byKey(a, b))
  const untimed = rows.filter((r) => !r.startsAt).sort(byKey)
  const days = new Map<string, Row[]>()
  for (const r of timed) {
    const day = formatCompetitionDay(r.startsAt!, tz)
    days.set(day, [...(days.get(day) ?? []), r])
  }
  const firstDay = utcToLocal(c.starts_at, tz).date
  const eventOptions = (events ?? [])
    .flatMap((e) =>
      e.event_definitions
        ? [{ id: e.id, label: `${e.event_definitions.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`, key: [categoryOrder(e.event_definitions.category), e.event_definitions.sort_order] }]
        : [],
    )
    .sort((a, b) => (a.key[0] ?? 0) - (b.key[0] ?? 0) || (a.key[1] ?? 0) - (b.key[1] ?? 0) || a.label.localeCompare(b.label))
    .map(({ id: eid, label }) => ({ id: eid, label }))
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  const renderRow = (r: Row) => {
    const local = r.startsAt ? utcToLocal(r.startsAt, tz) : { date: firstDay, time: '' }
    const rule = roundAdvances(r.kind) ? advanceRule(r.place, r.byTime) : null
    return (
      <li key={r.roundId} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
        <span className="font-display text-[24px] font-bold tabular-nums leading-none text-night">
          {r.startsAt ? formatCompetitionTime(r.startsAt, tz) : <span className="text-muted-foreground">--:--</span>}
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-night">
            {r.eventName} <span className="font-normal text-muted-foreground">{ROUND_LABEL[r.kind]}</span>
          </span>
          <span className="block text-[15px] text-muted-foreground">
            {r.eventFor}
            {rule && <span className="ml-2 font-semibold tabular-nums text-sprint-deep">{rule}</span>}
          </span>
          {problems.get(r.roundId)?.map((p) => (
            <span key={p} className="mt-1 block text-[15px] font-semibold text-destructive">
              {p}
            </span>
          ))}
        </span>
        {canManage && r.kind !== 'final' ? (
          <span className="col-start-2 sm:col-start-3 sm:row-start-1 sm:justify-self-end">
            <ConfirmAction
              action={removeRound}
              fields={{ id: r.roundId, competition_id: c.id }}
              label="Remove"
              question="Remove?"
              confirmLabel="Yes, remove"
              pendingLabel="Removing…"
              summary={`${ROUND_LABEL[r.kind]}, ${r.eventLabel}`}
            />
          </span>
        ) : null}
        {canManage && (
          <div className="col-span-2 sm:col-span-2 sm:col-start-2">
            <RoundEditor
              id={r.roundId}
              date={local.date}
              time={local.time}
              place={r.place}
              byTime={r.byTime}
              advances={roundAdvances(r.kind)}
              label={`${ROUND_LABEL[r.kind]}, ${r.eventLabel}`}
            />
          </div>
        )}
      </li>
    )
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}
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
          <p className="mt-8 max-w-[65ch] text-muted-foreground">
            All times are {zoneName(tz)}.
            {canManage && ' Q is how many go through on place in each heat; q is how many more go through on time.'}
          </p>
          {isStaff && (
            <p className="mt-2">
              <Link href={`/competitions/${c.id}/schedule/print`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                Print the schedule (PDF)
              </Link>
            </p>
          )}
          {problems.size > 0 && (
            <div className="mt-6">
              <FormMessage tone="error">
                {problems.size === 1 ? '1 round needs' : `${problems.size} rounds need`} a look: marked in red below. You can still save and publish; the times
                show publicly as set.
              </FormMessage>
            </div>
          )}

          {canManage && (
            <section aria-labelledby="add-round" className="mt-8 rounded-md border border-border p-5">
              <h2 id="add-round" className="mb-4 text-[18px] font-bold italic text-night">
                Add heats, semifinals or other rounds
              </h2>
              <AddRoundForm competitionId={c.id} events={eventOptions} />
            </section>
          )}

          {[...days].map(([day, list]) => (
            <section key={day} aria-label={day} className="mt-12">
              <h2 className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">{day}</h2>
              <ol className="divide-y divide-border border-b border-border">{list.map(renderRow)}</ol>
            </section>
          ))}

          {untimed.length > 0 && (
            <section aria-labelledby="untimed" className="mt-12">
              <h2 id="untimed" className="border-b-2 border-border pb-2 text-[22px] font-bold italic text-muted-foreground">
                No time yet <span className="font-display not-italic tabular-nums">{untimed.length}</span>
              </h2>
              <ul className="divide-y divide-border border-b border-border">{untimed.map(renderRow)}</ul>
            </section>
          )}
        </>
      )}
    </main>
  )
}
