import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setCheckInMode } from '@/app/(app)/competitions/check-in-actions'
import { CheckInBoard } from '@/components/competitions/check-in-board'
import { CheckInTimes } from '@/components/competitions/check-in-times'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { LiveRefresh } from '@/components/ui/live-refresh'
import { allRows } from '@/lib/all-rows'
import { checkMark, closesAt, opensAt, type CheckInEntry, type CheckInEvent } from '@/lib/check-in'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay } from '@/lib/competitions'
import { entrant } from '@/lib/entrants'
import { compareEvents, eventFor } from '@/lib/events'
import { photoUrls } from '@/lib/photos'

export const metadata: Metadata = { title: 'Check-in — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  on: { tone: 'success', text: 'Check-in is on. First rounds are now seeded only from athletes marked here.' },
  off: { tone: 'success', text: 'Check-in is off. Everyone entered is seeded, except those marked absent.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

/** The call room: find athletes by event, name, bib or club, and tap them in. */
export default async function CheckInPage({ params, searchParams }: PageProps<'/competitions/[id]/check-in'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, canApprove, canCheckIn, checkInOnly, isStaff } = await loadCompetition(id, `/competitions/${id}/check-in`)
  if (!isStaff) notFound()

  const [{ data: setting }, { data: eventRows }, entryRows, bibs] = await Promise.all([
    supabase.from('competitions').select('check_in').eq('id', c.id).maybeSingle(),
    supabase
      .from('competition_events')
      .select('id, sex, check_in_opens, check_in_closes, age_groups(name, sort_order), event_definitions(name, category, sort_order), event_rounds(starts_at)')
      .eq('competition_id', c.id),
    allRows((from, to) =>
      supabase
        .from('entries')
        .select(
          'id, status, competition_event_id, athlete_id, team_name, checked_in_at, absent_at, athletes(first_name, last_name, sex, country_code, user_id, clubs(name)), relay_members(leg, athletes(first_name, last_name))',
        )
        .eq('competition_id', c.id)
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) => supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id).order('athlete_id').range(from, to)),
  ])
  const on = setting?.check_in ?? false
  // Faces for the call room, where the athlete added one (managers only: the bucket's rules).
  const photos = await photoUrls(supabase, entryRows.flatMap((e) => e.athletes?.user_id ?? []))
  const bibOf = new Map(bibs.map((b) => [b.athlete_id, b.number]))

  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: c.timezone })
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: c.timezone })
  const events = [...(eventRows ?? [])].sort(compareEvents).flatMap((e): CheckInEvent[] => {
    if (!e.event_definitions) return []
    const starts = e.event_rounds.flatMap((r) => (r.starts_at ? [Date.parse(r.starts_at)] : []))
    const base = { start: starts.length ? Math.min(...starts) : null, opens: e.check_in_opens, closes: e.check_in_closes }
    // With the day when it is not the day of the event itself.
    const at = (t: number | null) => (t === null || base.start === null ? null : `${day.format(t) === day.format(base.start) ? '' : `${day.format(t)}, `}${time.format(t)}`)
    return [
      {
        id: e.id,
        label: `${e.event_definitions.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
        ...base,
        day: base.start === null ? null : day.format(base.start),
        startTime: base.start === null ? null : time.format(base.start),
        opensText: at(opensAt(base)),
        closesText: at(closesAt(base)),
      },
    ]
  })
  const known = new Set(events.map((e) => e.id))
  const entries = entryRows.flatMap((e): CheckInEntry[] => {
    const who = entrant(e)
    if (!who || !known.has(e.competition_event_id)) return []
    return [
      {
        id: e.id,
        eventId: e.competition_event_id,
        personId: who.athleteId ?? e.id,
        name: who.name,
        detail: who.detail,
        club: e.athletes?.clubs?.name ?? null,
        countryCode: who.countryCode,
        sex: who.sex,
        photo: photos.get(e.athletes?.user_id ?? '') ?? null,
        bib: (who.athleteId && bibOf.get(who.athleteId)) || null,
        scratched: e.status === 'scratched',
        mark: checkMark(e),
      },
    ]
  })
  const entered = new Set(entries.map((e) => e.eventId))
  const withEntries = events.filter((e) => entered.has(e.id))
  const renderedAt = new Date()
  const scratchedNow = Number(query.n)
  const notice =
    query.notice === 'no-shows' && Number.isInteger(scratchedNow)
      ? {
          tone: 'success' as const,
          text:
            scratchedNow === 0
              ? 'Nobody to scratch: everyone left in this event is marked here.'
              : `Scratched ${scratchedNow} ${scratchedNow === 1 ? 'entry' : 'entries'} not marked here. Restore anyone on the Entries page.`,
        }
      : typeof query.notice === 'string'
        ? NOTICES[query.notice]
        : undefined

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {!checkInOnly && (
        <p className="crumb mb-4 text-[15px]">
          <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            {org.name}
          </Link>
        </p>
      )}
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      {checkInOnly ? (
        <p className="mt-2 text-[16px] text-muted-foreground">
          {[...new Set([formatCompetitionDay(c.starts_at, c.timezone), formatCompetitionDay(c.ends_at, c.timezone)])].join(' to ')}
          {c.venue_name && `, ${c.venue_name}`}
        </p>
      ) : (
        <CompetitionTabs id={c.id} current="check-in" staff={isStaff} manage={canManage} />
      )}

      {!checkInOnly && (
        <section aria-labelledby="mode" className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-line px-5 py-4">
          <div className="max-w-[55ch]">
            <h2 id="mode" className="font-semibold text-night">
              Check-in is {on ? 'on' : 'off'}
            </h2>
            <p className="text-[15px] text-muted-foreground">
              {on
                ? 'First rounds are seeded only from athletes marked here. Everyone else is left off the start list.'
                : 'Everyone entered is seeded, except those marked absent. Turn check-in on to seed only athletes marked here.'}
            </p>
          </div>
          {canManage && (
            <form action={setCheckInMode}>
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="on" value={String(!on)} />
              <Button type="submit" variant={on ? 'outline' : 'default'}>
                {on ? 'Turn check-in off' : 'Turn check-in on'}
              </Button>
            </form>
          )}
        </section>
      )}

      {canManage && events.length > 0 && <CheckInTimes competitionId={c.id} events={events} />}

      {withEntries.length === 0 ? (
        <p className="mt-8 text-muted-foreground">Nobody is entered yet.</p>
      ) : (
        <>
          <CheckInBoard
            competitionId={c.id}
            events={withEntries}
            entries={entries}
            now={renderedAt.getTime()}
            on={on}
            canManage={canManage}
            canCheckIn={canCheckIn}
            anyTime={canApprove}
            first={withEntries.find((e) => e.id === query.event)?.id ?? null}
          />
          <div className="mt-6">
            <LiveRefresh renderedAt={renderedAt.toISOString()} timeZone={c.timezone} />
          </div>
        </>
      )}
    </main>
  )
}
