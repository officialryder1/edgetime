import 'server-only'
import { ROUND_LABEL, compareKeys, eventFor, eventKey, roundOrder, type RoundKind } from '@/lib/events'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/** Every round of a competition, in the order the day runs: by start time, then by programme order. */
export async function loadRounds(supabase: Client, competitionId: string) {
  const { data: eventRows } = await supabase
    .from('competition_events')
    .select(
      'id, event_code, sex, hurdle_cm, implement_g, race_label, age_groups(name, min_age, max_age, sort_order), event_definitions(code, name, category, distance_m, sort_order, uses_lanes, result_type, wind_measured, road_race_profile, sport), event_rounds(id, kind, part, part_code, title, timing, starts_at, advance_by_place, advance_by_time, part_definition:event_definitions(code, name, category, distance_m, sort_order, uses_lanes, result_type, wind_measured, road_race_profile, sport))',
    )
    .eq('competition_id', competitionId)
    .throwOnError()

  return (eventRows ?? [])
    .flatMap((e) => {
      const def = e.event_definitions
      if (!def) return []
      const kinds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind, a.part) - roundOrder(b.kind, b.part))
      // The events of a decathlon or heptathlon do not send athletes on, so they are all first rounds with nothing after them.
      const combined = kinds.some((r) => r.part !== null)
      return kinds.map((r, i) => ({
        id: r.id,
        kind: r.kind as RoundKind,
        /** Which event of a decathlon or heptathlon this is: 1, 2... Null for any other round. */
        part: r.part,
        /** The final of a decathlon or heptathlon: nobody competes in it, its points are added up from the parts. */
        overall: combined && r.part === null,
        /** "Heats", "Final"; "1. 100m" and "Overall points" in a decathlon. */
        name: r.part !== null ? `${r.part}. ${r.part_definition?.name}` : combined ? 'Overall points' : ROUND_LABEL[r.kind],
        eventName: def.name,
        startsAt: r.starts_at,
        timing: r.timing,
        advanceByPlace: r.advance_by_place,
        advanceByTime: r.advance_by_time,
        eventId: e.id,
        /** Of the event itself, so a decathlon's long jump is still combined. */
        category: def.category,
        sex: e.sex,
        label: `${r.title ?? def.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
        def: r.part_definition ?? def,
        facts: { code: r.part_code ?? e.event_code, sex: e.sex, ages: e.age_groups, size: e.hurdle_cm ?? e.implement_g, label: e.race_label },
        isFirst: combined || i === 0,
        previous: !combined && i > 0 ? { id: kinds[i - 1]!.id, kind: kinds[i - 1]!.kind as RoundKind } : null,
        next: !combined && i < kinds.length - 1 ? { id: kinds[i + 1]!.id, kind: kinds[i + 1]!.kind as RoundKind } : null,
        order: [...eventKey(e), roundOrder(r.kind, r.part)],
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
