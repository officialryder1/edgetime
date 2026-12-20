// Team and individual standings from official finals (rows from public.competition_scoring, migration
// 20261230000000_scoring). Pure, so it is unit-tested.
import { listName } from '@/lib/athletes'
import { placeResults, type ResultKind, type ResultStatus } from '@/lib/results'

export type ScoringRow = {
  round_id: string
  event_name: string
  sex: 'women' | 'men' | 'mixed'
  age_group: string | null
  age_group_order: number | null
  result_type: ResultKind
  relay: boolean
  entry_id: string
  athlete_id: string | null
  first_name: string | null
  last_name: string | null
  country_code: string | null
  club: string | null
  team_name: string | null
  status: ResultStatus
  mark: number | null
  /** Field events: how ties on the mark are broken (lib/results.ts Result). */
  tiebreak?: number[] | null
}

/** The points tables an organizer can pick; empty means the meet is not scored. */
export const SCORING_PRESETS = [
  { key: '8', label: '8-7-6-5-4-3-2-1', points: [8, 7, 6, 5, 4, 3, 2, 1] },
  { key: '10', label: '10-8-6-5-4-3-2-1', points: [10, 8, 6, 5, 4, 3, 2, 1] },
  { key: '7', label: '7-5-4-3-2-1', points: [7, 5, 4, 3, 2, 1] },
  { key: '5', label: '5-3-1', points: [5, 3, 1] },
  { key: 'none', label: 'No scoring', points: [] },
] as const

export const presetOf = (points: readonly number[]) =>
  SCORING_PRESETS.find((p) => p.points.length === points.length && p.points.every((v, i) => v === points[i]))

/** A meet team's name (competition_teams.name). */
export const MEET_TEAM_NAME_MAX = 80

export type Score = { entryId: string; place: number; points: number }

/**
 * Points per place in one final. Athletes who tie share the points of the places they cover, so a tie for 2nd
 * under 8-7-6 gives each (7 + 6) / 2 = 6.5. Only valid marks score.
 */
export function scoreFinal(rows: (Pick<ScoringRow, 'entry_id' | 'status' | 'mark'> & { tiebreak?: number[] | null })[], kind: ResultKind, table: readonly number[]): Score[] {
  const places = placeResults(rows.map((r) => ({ entryId: r.entry_id, status: r.status, mark: r.mark, tiebreak: r.tiebreak })), kind)
  const tied = new Map<number, number>()
  for (const p of places.values()) tied.set(p, (tied.get(p) ?? 0) + 1)
  return [...places].map(([entryId, place]) => {
    const n = tied.get(place)!
    const sum = table.slice(place - 1, place - 1 + n).reduce((a, b) => a + b, 0)
    return { entryId, place, points: Math.round((sum / n) * 100) / 100 }
  })
}

export type TeamStanding = { rank: number; team: string; points: number; medals: [number, number, number] }
export type ScorerStanding = { rank: number; athleteId: string; name: string; club: string | null; countryCode: string | null; points: number; events: number }
export type StandingsTable = { key: string; title: string; teams: TeamStanding[] }
export type Standings = { tables: StandingsTable[]; scorers: { women: ScorerStanding[]; men: ScorerStanding[] }; finals: number }

type Scored = ScoringRow & Score

/** Ranks by points, then most wins, seconds, thirds; equal on all of them shares the rank. */
function rankBy<T extends { points: number; medals: [number, number, number] }>(list: T[]): (T & { rank: number })[] {
  const key = (t: T) => [t.points, ...t.medals]
  const sorted = [...list].sort((a, b) => {
    const [ka, kb] = [key(a), key(b)]
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i]! - ka[i]!
    return 0
  })
  return sorted.map((t, i, all) => {
    let first = i
    while (first > 0 && key(all[first - 1]!).every((v, j) => v === key(t)[j])) first--
    return { ...t, rank: first + 1 }
  })
}

function teamTable(rows: Scored[]): TeamStanding[] {
  const teams = new Map<string, { team: string; points: number; medals: [number, number, number] }>()
  for (const r of rows) {
    // A relay of mixed clubs scores under its own team name; an athlete with no club scores for no team.
    const team = r.club ?? (r.relay ? r.team_name : null)
    if (!team || r.points <= 0) continue
    const t = teams.get(team) ?? { team, points: 0, medals: [0, 0, 0] as [number, number, number] }
    t.points = Math.round((t.points + r.points) * 100) / 100
    if (r.place <= 3) t.medals[r.place - 1]!++
    teams.set(team, t)
  }
  return rankBy([...teams.values()]).map(({ rank, team, points, medals }) => ({ rank, team, points, medals }))
}

function scorerTable(rows: Scored[]): ScorerStanding[] {
  const people = new Map<string, Omit<ScorerStanding, 'rank'> & { medals: [number, number, number] }>()
  for (const r of rows) {
    if (r.relay || !r.athlete_id || r.points <= 0) continue
    const p = people.get(r.athlete_id) ?? {
      athleteId: r.athlete_id,
      name: listName(r.first_name ?? '', r.last_name ?? ''),
      club: r.club,
      countryCode: r.country_code,
      points: 0,
      events: 0,
      medals: [0, 0, 0] as [number, number, number],
    }
    p.points = Math.round((p.points + r.points) * 100) / 100
    p.events++
    if (r.place <= 3) p.medals[r.place - 1]!++
    people.set(r.athlete_id, p)
  }
  return rankBy([...people.values()]).map((p) => ({ rank: p.rank, athleteId: p.athleteId, name: p.name, club: p.club, countryCode: p.countryCode, points: p.points, events: p.events }))
}

/**
 * Standings for a meet: team tables for women, men and overall (mixed events count in overall only), then one per
 * age group (all sexes), and the top individual scorers among women and among men. Relays score for teams only.
 */
export function buildStandings(rows: ScoringRow[], table: readonly number[]): Standings {
  const byRound = new Map<string, ScoringRow[]>()
  for (const r of rows) byRound.set(r.round_id, [...(byRound.get(r.round_id) ?? []), r])
  const scored: Scored[] = []
  for (const finalRows of byRound.values()) {
    const scores = new Map(scoreFinal(finalRows, finalRows[0]!.result_type, table).map((s) => [s.entryId, s]))
    for (const r of finalRows) {
      const s = scores.get(r.entry_id)
      if (s) scored.push({ ...r, ...s })
    }
  }

  const groups = [...new Map(
    scored
      .filter((r) => r.age_group)
      .sort((a, b) => (a.age_group_order ?? 0) - (b.age_group_order ?? 0) || a.age_group!.localeCompare(b.age_group!))
      .map((r) => [r.age_group!, r.age_group!] as const),
  ).keys()]

  const tables: StandingsTable[] = [
    { key: 'overall', title: 'Overall', teams: teamTable(scored) },
    { key: 'women', title: 'Women', teams: teamTable(scored.filter((r) => r.sex === 'women')) },
    { key: 'men', title: 'Men', teams: teamTable(scored.filter((r) => r.sex === 'men')) },
    ...groups.map((g) => ({ key: `age:${g}`, title: g, teams: teamTable(scored.filter((r) => r.age_group === g)) })),
  ].filter((t) => t.teams.length > 0)

  return {
    tables,
    scorers: { women: scorerTable(scored.filter((r) => r.sex === 'women')), men: scorerTable(scored.filter((r) => r.sex === 'men')) },
    finals: byRound.size,
  }
}

/** 6.5 stays 6.5, 7 stays 7. */
export const formatPoints = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''))
