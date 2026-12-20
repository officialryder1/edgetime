import 'server-only'
import { listName, type AthleteSex } from '@/lib/athletes'
import { categoryOrder } from '@/lib/events'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

export type BibEntry = {
  id: string
  bib: number | null
  name: string
  firstName: string
  lastName: string
  sex: AthleteSex
  countryCode: string | null
  club: string | null
  clubId: string | null
  events: { id: string; label: string; scratched: boolean }[]
}

type Person = { first_name: string; last_name: string; sex: AthleteSex; country_code: string | null; club_id: string | null; clubs: { name: string } | null }

/**
 * Every athlete in a competition, by bib number; athletes without a bib come last, by name. Relay runners count too
 * (legs and reserves), so a runner who only runs relays is listed and gets a bib, as allocate_bibs numbers them.
 */
export async function loadBibList(supabase: Client, competitionId: string): Promise<BibEntry[]> {
  const [{ data: entries }, { data: bibs }] = await Promise.all([
    supabase
      .from('entries')
      .select(
        'status, athlete_id, team_name, competition_event_id, athletes(first_name, last_name, sex, country_code, club_id, clubs(name)), relay_members(athlete_id, athletes(first_name, last_name, sex, country_code, club_id, clubs(name))), competition_events(age_groups(name, sort_order), event_definitions(name, category, sort_order))',
      )
      .eq('competition_id', competitionId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', competitionId),
  ])

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const people = new Map<string, BibEntry & { order: number[][] }>()
  for (const e of entries ?? []) {
    const def = e.competition_events?.event_definitions
    if (!def) continue
    const ageGroup = e.competition_events?.age_groups
    const label = `${def.name}${ageGroup ? ` ${ageGroup.name}` : ''}${e.team_name ? ` (${e.team_name})` : ''}`
    // An individual entry is one athlete; a relay team is each of its runners.
    const runners: [string, Person][] = e.team_name
      ? e.relay_members.flatMap((m) => (m.athletes ? [[m.athlete_id, m.athletes] as [string, Person]] : []))
      : e.athlete_id && e.athletes
        ? [[e.athlete_id, e.athletes]]
        : []
    for (const [id, a] of runners) {
      const p = people.get(id) ?? {
        id,
        bib: bibOf.get(id) ?? null,
        name: listName(a.first_name, a.last_name),
        firstName: a.first_name,
        lastName: a.last_name,
        sex: a.sex,
        countryCode: a.country_code,
        club: a.clubs?.name ?? null,
        clubId: a.club_id,
        events: [],
        order: [],
      }
      p.events.push({ id: e.competition_event_id, label, scratched: e.status === 'scratched' })
      p.order.push([categoryOrder(def.category), def.sort_order, ageGroup?.sort_order ?? -1])
      people.set(id, p)
    }
  }

  return [...people.values()]
    .map(({ order, ...p }) => {
      // Events in programme order, as on the participants page.
      const idx = p.events.map((_, i) => i).sort((x, y) => order[x]!.reduce((d, v, k) => d || v - order[y]![k]!, 0))
      return { ...p, events: idx.map((i) => p.events[i]!) }
    })
    .sort((a, b) => (a.bib ?? Infinity) - (b.bib ?? Infinity) || a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
}
