import 'server-only'
import { categoryOrder, eventFor, roundOrder, type RoundKind } from '@/lib/events'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

const SEX_ORDER = { women: 0, men: 1, mixed: 2 } as const

/** Every round of a competition, in the order the day runs: by start time, then by programme order. */
export async function loadRounds(supabase: Client, competitionId: string) {
  const { data: eventRows } = await supabase
    .from('competition_events')
    .select(
      'id, sex, age_groups(name, sort_order), event_definitions(name, category, sort_order, uses_lanes, result_type, wind_measured, road_race_profile), event_rounds(id, kind, starts_at, advance_by_place, advance_by_time)',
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
        advanceByPlace: r.advance_by_place,
        advanceByTime: r.advance_by_time,
        eventId: e.id,
        label: `${def.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
        def,
        isFirst: i === 0,
        previous: i > 0 ? { id: kinds[i - 1]!.id, kind: kinds[i - 1]!.kind as RoundKind } : null,
        next: i < kinds.length - 1 ? { id: kinds[i + 1]!.id, kind: kinds[i + 1]!.kind as RoundKind } : null,
        order: [categoryOrder(def.category), def.sort_order, e.age_groups?.sort_order ?? -1, SEX_ORDER[e.sex], roundOrder(r.kind)],
      }))
    })
    .sort((a, b) => {
      if (a.startsAt && b.startsAt && a.startsAt !== b.startsAt) return a.startsAt.localeCompare(b.startsAt)
      if (a.startsAt && !b.startsAt) return -1
      if (!a.startsAt && b.startsAt) return 1
      for (let i = 0; i < a.order.length; i++) if (a.order[i] !== b.order[i]) return a.order[i]! - b.order[i]!
      return 0
    })
}

export type Round = Awaited<ReturnType<typeof loadRounds>>[number]

const FIELD = new Set(['jump', 'throw', 'combined'])
/** Field events compete in groups; everything else in heats. */
export function unitOf(round: Round): 'heat' | 'group' {
  return FIELD.has(round.def.category) ? 'group' : 'heat'
}
