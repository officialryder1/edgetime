import 'server-only'
import { allRows } from '@/lib/all-rows'
import { loadBibs } from '@/lib/bibs'
import { entrant } from '@/lib/entrants'
import { SEX_LABEL, type EventSex } from '@/lib/events'
import { loadRounds } from '@/lib/rounds'
import { ROUND_NUMBER, raceName, type StartListPlace, type TimingAthlete, type TimingRace } from '@/lib/timing'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

export type CompetitionRace = TimingRace & {
  key: string
  roundId: string
  heatId: string
  label: string
  /** "Heat 2", or null when the round is a single race. */
  heatWord: string | null
  /** The heat's wind is measured (sprints and hurdles); jumps are not timed by FinishLynx. */
  windMeasured: boolean
  currentWind: number | null
  official: boolean
  startList: StartListPlace[]
}

export const raceKey = (event: number, round: number, heat: number) => `${event}-${round}-${heat}`

/**
 * Every timed race of a competition with a start list, in running order: what FinishLynx needs, and what a .lif file
 * is matched against. Field events are left out; FinishLynx times races.
 */
export async function loadTimingRaces(supabase: Client, competitionId: string) {
  const rounds = (await loadRounds(supabase, competitionId)).filter((r) => r.def.result_type === 'time')
  const roundIds = rounds.map((r) => r.id)
  if (roundIds.length === 0) return { races: [] as CompetitionRace[], athletes: [] as TimingAthlete[], withoutBib: 0 }

  const [{ data: events }, heats, entries, bibOf, approvals] = await Promise.all([
    supabase.from('competition_events').select('id, timing_number, sex, age_groups(name)').eq('competition_id', competitionId),
    allRows((from, to) =>
      supabase
        .from('heats')
        .select('id, number, wind, event_round_id, heat_assignments(position, entry_id)')
        .in('event_round_id', roundIds)
        .order('number')
        .order('id')
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from('entries')
        .select('id, status, absent_at, athlete_id, team_name, athletes(first_name, last_name, clubs(name)), relay_members(leg, athletes(first_name, last_name))')
        .eq('competition_id', competitionId)
        .order('id')
        .range(from, to),
    ),
    loadBibs(supabase, competitionId),
    allRows((from, to) => supabase.from('heat_approvals').select('heat_id').in('event_round_id', roundIds).is('revoked_at', null).order('id').range(from, to)),
  ])

  const eventOf = new Map((events ?? []).map((e) => [e.id, e]))
  const official = new Set(approvals.map((a) => a.heat_id))
  // A relay team goes to the timing system under its name, without a bib; its result is matched by lane.
  const entryOf = new Map(
    entries.flatMap((e) => {
      const who = entrant(e)
      if (!who) return []
      return [
        [
          e.id,
          {
            out: e.status === 'scratched' || e.absent_at !== null,
            bib: who.athleteId ? (bibOf.get(who.athleteId) ?? null) : null,
            lastName: who.lastName,
            firstName: who.firstName,
            club: who.athleteId ? who.detail : null,
            team: !who.athleteId,
            name: who.name,
          },
        ] as const,
      ]
    }),
  )

  const races: CompetitionRace[] = []
  for (const round of rounds) {
    const event = eventOf.get(round.eventId)
    if (!event) continue
    const roundNo = ROUND_NUMBER[round.kind] + (round.part ?? 0)
    const roundHeats = heats.filter((h) => h.event_round_id === round.id)
    for (const heat of roundHeats) {
      const placed = [...heat.heat_assignments]
        .sort((a, b) => a.position - b.position)
        .flatMap((a) => {
          const e = entryOf.get(a.entry_id)
          return e ? [{ ...e, entryId: a.entry_id, position: a.position }] : []
        })
      if (placed.length === 0) continue
      const name = raceName({
        sex: SEX_LABEL[event.sex as EventSex],
        event: round.def.name,
        ageGroup: event.age_groups?.name ?? null,
        round: round.part !== null ? round.eventName : round.name,
      })
      races.push({
        key: raceKey(event.timing_number, roundNo, heat.number),
        event: event.timing_number,
        round: roundNo,
        heat: heat.number,
        name,
        // With two in a lane the lane does not say who it is: then the bib must.
        usesLanes: round.def.uses_lanes && !placed.some((p) => p.position % 1 > 0),
        // Withdrawn and absent athletes stay on the start list here but do not go to the timing system.
        athletes: placed.filter((p) => !p.out),
        roundId: round.id,
        heatId: heat.id,
        label: `${round.label}, ${round.name}`,
        heatWord: roundHeats.length > 1 ? `Heat ${heat.number}` : null,
        windMeasured: round.def.wind_measured,
        currentWind: heat.wind,
        official: official.has(heat.id),
        startList: placed.map((p) => ({ entryId: p.entryId, bib: p.bib, position: p.position, name: p.name })),
      })
    }
  }

  const athletes = [...new Map(races.flatMap((r) => r.athletes.filter((a) => !a.team)).map((a) => [`${a.bib}-${a.lastName}-${a.firstName}`, a])).values()]
  const withoutBib = new Set(races.flatMap((r) => r.athletes.filter((a) => a.bib === null && !a.team).map((a) => `${a.lastName}-${a.firstName}`))).size
  return { races, athletes, withoutBib }
}
