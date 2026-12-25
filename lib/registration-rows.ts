import 'server-only'
import type { RegistrationRow } from '@/components/competitions/registration-board'
import { compareEvents } from '@/lib/events'
import { formatMark } from '@/lib/results'
import type { createClient } from '@/lib/supabase/server'

/** Each event's registration settings, with how many are entered and waiting. */
export async function registrationRows(supabase: Awaited<ReturnType<typeof createClient>>, competitionId: string): Promise<RegistrationRow[]> {
  const { data } = await supabase
    .from('competition_events')
    .select(
      'id, event_code, sex, hidden, entries_open, max_entries, entry_standard, age_groups(name, sort_order), event_definitions(name, category, sort_order, result_type, road_race_profile), entries(status), registrations(status)',
    )
    .eq('competition_id', competitionId)
  return [...(data ?? [])].sort(compareEvents).flatMap((e) => {
    const def = e.event_definitions
    if (!def) return []
    return [
      {
        id: e.id,
        name: def.name,
        sex: e.sex,
        age: e.age_groups?.name ?? null,
        hidden: e.hidden,
        kind: def.result_type,
        relay: def.category === 'relay',
        entered: e.entries.filter((x) => x.status === 'entered').length,
        waiting: e.registrations.filter((x) => x.status === 'pending').length,
        open: e.entries_open,
        max: e.max_entries === null ? '' : String(e.max_entries),
        standard: e.entry_standard === null ? '' : formatMark(e.entry_standard, def.result_type, { exact: !def.road_race_profile, road: def.road_race_profile }),
      },
    ]
  })
}
