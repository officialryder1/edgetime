import 'server-only'
import { compareKeys, eventFor, eventKey, roundOrder, type RoundKind } from '@/lib/events'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** Every round of a competition, in the order the day runs: by start time, then by programme order. */
export async function loadRounds(supabase: Client, competitionId: string) {
  const { data: eventRows } = await supabase
    .from('competition_events')
    .select(
      'id, event_code, sex, hurdle_cm, implement_g, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order, uses_lanes, result_type, wind_measured, road_race_profile), event_rounds(id, kind, title, timing, starts_at, advance_by_place, advance_by_time)',
    )
    .eq('competition_id', competitionId)

  return (eventRows ?? [])
    .flatMap((e) => {
      const def = e.event_definitions
      if (!def) return []
      const kinds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind) - roundOrder(b.kind))
      return kinds.map((r, i) => ({
        id: r.id,
        kind: r.kind as RoundKind,
        startsAt: r.starts_at,
        timing: r.timing,
        advanceByPlace: r.advance_by_place,
        advanceByTime: r.advance_by_time,
        eventId: e.id,
        sex: e.sex,
        label: `${r.title ?? def.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
        def,
        facts: { code: e.event_code, sex: e.sex, ages: e.age_groups, size: e.hurdle_cm ?? e.implement_g },
        isFirst: i === 0,
        previous: i > 0 ? { id: kinds[i - 1]!.id, kind: kinds[i - 1]!.kind as RoundKind } : null,
        next: i < kinds.length - 1 ? { id: kinds[i + 1]!.id, kind: kinds[i + 1]!.kind as RoundKind } : null,
        order: [...eventKey(e), roundOrder(r.kind)],
      }))
    })
    .sort((a, b) => {
      if (a.startsAt && b.startsAt && a.startsAt !== b.startsAt) return a.startsAt.localeCompare(b.startsAt)
      if (a.startsAt && !b.startsAt) return -1
      if (!a.startsAt && b.startsAt) return 1
      return compareKeys(a.order, b.order)
    })
}

export type Round = Awaited<ReturnType<typeof loadRounds>>[number]

/** Races run in heats; jumps, throws and combined events compete in groups. */
export function unitOf(round: Round): 'heat' | 'group' {
  return round.def.result_type === 'time' ? 'heat' : 'group'
}
