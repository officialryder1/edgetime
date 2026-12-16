import 'server-only'
import { listName } from '@/lib/athletes'
import { categoryOrder } from '@/lib/events'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

export type BibEntry = {
  id: string
  bib: number | null
  name: string
  firstName: string
  lastName: string
  sex: string
  countryCode: string | null
  club: string | null
  events: { id: string; label: string; scratched: boolean }[]
}

/** Every athlete entered in a competition, by bib number; athletes without a bib come last, by name. Relay-only runners are not listed, as on the participants page. */
export async function loadBibList(supabase: Client, competitionId: string): Promise<BibEntry[]> {
  const [{ data: entries }, { data: bibs }] = await Promise.all([
    supabase
      .from('entries')
      .select(
        'status, athlete_id, competition_event_id, athletes(first_name, last_name, sex, country_code, clubs(name)), competition_events(age_groups(name, sort_order), event_definitions(name, category, sort_order))',
      )
      .eq('competition_id', competitionId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', competitionId),
  ])

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const people = new Map<string, BibEntry & { order: number[][] }>()
  for (const e of entries ?? []) {
    const a = e.athletes
    const def = e.competition_events?.event_definitions
    if (!a || !e.athlete_id || !def) continue
    const ageGroup = e.competition_events?.age_groups
    const p = people.get(e.athlete_id) ?? {
      id: e.athlete_id,
      bib: bibOf.get(e.athlete_id) ?? null,
      name: listName(a.first_name, a.last_name),
      firstName: a.first_name,
      lastName: a.last_name,
      sex: a.sex,
      countryCode: a.country_code,
      club: a.clubs?.name ?? null,
      events: [],
      order: [],
    }
    p.events.push({ id: e.competition_event_id, label: `${def.name}${ageGroup ? ` ${ageGroup.name}` : ''}`, scratched: e.status === 'scratched' })
    p.order.push([categoryOrder(def.category), def.sort_order, ageGroup?.sort_order ?? -1])
    people.set(e.athlete_id, p)
  }

  return [...people.values()]
    .map(({ order, ...p }) => {
      // Events in programme order, as on the participants page.
      const idx = p.events.map((_, i) => i).sort((x, y) => order[x]!.reduce((d, v, k) => d || v - order[y]![k]!, 0))
      return { ...p, events: idx.map((i) => p.events[i]!) }
    })
    .sort((a, b) => (a.bib ?? Infinity) - (b.bib ?? Infinity) || a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
}
