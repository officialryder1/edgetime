import 'server-only'
import { allRows } from '@/lib/all-rows'
import { checkMark, closesAt, opensAt, type CheckInEntry, type CheckInEvent } from '@/lib/check-in'
import { entrant } from '@/lib/entrants'
import { compareEvents, eventFor } from '@/lib/events'
import { photoUrls } from '@/lib/photos'
import type { createClient } from '@/lib/supabase/server'

/** The events with entries, in programme order, and every entry with its mark: for the Check-in page and its printed list. */
export async function checkInRows(supabase: Awaited<ReturnType<typeof createClient>>, c: { id: string; timezone: string }) {
  const [{ data: eventRows }, entryRows, bibs] = await Promise.all([
    supabase
      .from('competition_events')
      .select('id, sex, check_in_opens, check_in_closes, check_in_saved_at, age_groups(name, sort_order), event_definitions(name, category, sort_order), event_rounds(starts_at)')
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
        category: e.event_definitions.category,
        label: `${e.event_definitions.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
        ...base,
        day: base.start === null ? null : day.format(base.start),
        startTime: base.start === null ? null : time.format(base.start),
        opensText: at(opensAt(base)),
        closesText: at(closesAt(base)),
        savedText: e.check_in_saved_at && time.format(Date.parse(e.check_in_saved_at)),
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
  return { events, withEntries: events.filter((e) => entered.has(e.id)), entries }
}
