// Medal tables (teams and athletes) and athlete points from official finals (rows from public.competition_scoring, migration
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

/**
 * `competitions.scoring_points`: the points an athlete gets per place, 1st first. A meet shows standings (medal table
 * and athlete points) when it is not empty; turning them on starts from these, the column's default.
 */
export const DEFAULT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1]
export const SCORED_PLACES_MAX = 12

/** "1st", "2nd", "3rd", "4th" up to 12th. */
export const ordinal = (n: number) => `${n}${['st', 'nd', 'rd'][n - 1] ?? 'th'}`

/** Reads the organizer's points, one box per place. A place never earns more than the one before it. */
export function readPoints(raw: string[]): { ok: true; points: number[] } | { ok: false; message: string } {
  const boxes = raw.map((v) => v.trim())
  while (boxes.at(-1) === '') boxes.pop()
  if (boxes.length === 0 || boxes.length > SCORED_PLACES_MAX) return { ok: false, message: 'Give at least 1st place some points.' }
  for (const [i, v] of boxes.entries()) {
    const place = ordinal(i + 1)
    if (v === '') return { ok: false, message: `${place} place is empty but a lower place has points. Fill it in.` }
    if (!/^[1-9]\d?$/.test(v)) return { ok: false, message: `Points for ${place} place must be a whole number from 1 to 99.` }
    if (i > 0 && Number(v) > Number(boxes[i - 1])) return { ok: false, message: `${place} place can’t get more points than ${ordinal(i)}.` }
  }
  return { ok: true, points: boxes.map(Number) }
}

/** A meet team's name (competition_teams.name). */
export const MEET_TEAM_NAME_MAX = 80

export type Medals = [gold: number, silver: number, bronze: number]
export type Placing = { entryId: string; place: number }

/** Places in one final from valid marks; athletes who tie share the place, so a tie for 1st gives two golds. */
export function placeFinal(rows: (Pick<ScoringRow, 'entry_id' | 'status' | 'mark'> & { tiebreak?: number[] | null })[], kind: ResultKind): Placing[] {
  const places = placeResults(rows.map((r) => ({ entryId: r.entry_id, status: r.status, mark: r.mark, tiebreak: r.tiebreak })), kind)
  return [...places].map(([entryId, place]) => ({ entryId, place }))
}

export type TeamStanding = { rank: number; team: string; medals: Medals; total: number }
export type MedallistStanding = { rank: number; athleteId: string; name: string; club: string | null; countryCode: string | null; medals: Medals; total: number }
/** Points an athlete collected over the meet, and what each final gave them. */
export type PointsStanding = { rank: number; athleteId: string; name: string; club: string | null; countryCode: string | null; points: number; events: { name: string; points: number }[] }
export type StandingsTable = { key: string; title: string; teams: TeamStanding[] }
export type Standings = { tables: StandingsTable[]; medallists: { women: MedallistStanding[]; men: MedallistStanding[] }; points: { women: PointsStanding[]; men: PointsStanding[] }; finals: number }

type Placed = ScoringRow & Placing

const total = (m: Medals) => m[0] + m[1] + m[2]

/** Ranks by golds, then silvers, then bronzes; equal on all three shares the rank. */
function rankBy<T extends { medals: Medals }>(list: T[], name: (t: T) => string): (T & { rank: number })[] {
  const cmp = (a: T, b: T) => b.medals[0] - a.medals[0] || b.medals[1] - a.medals[1] || b.medals[2] - a.medals[2]
  const sorted = [...list].sort((a, b) => cmp(a, b) || name(a).localeCompare(name(b)))
  return sorted.map((t, i, all) => {
    let first = i
    while (first > 0 && cmp(all[first - 1]!, t) === 0) first--
    return { ...t, rank: first + 1 }
  })
}

function teamTable(rows: Placed[]): TeamStanding[] {
  const teams = new Map<string, { team: string; medals: Medals }>()
  for (const r of rows) {
    // A relay of mixed clubs wins under its own team name; an athlete with no club wins for no team.
    const team = r.club ?? (r.relay ? r.team_name : null)
    if (!team || r.place > 3) continue
    const t = teams.get(team) ?? { team, medals: [0, 0, 0] as Medals }
    t.medals[r.place - 1]!++
    teams.set(team, t)
  }
  return rankBy([...teams.values()], (t) => t.team).map(({ rank, team, medals }) => ({ rank, team, medals, total: total(medals) }))
}

function medallistTable(rows: Placed[]): MedallistStanding[] {
  const people = new Map<string, Omit<MedallistStanding, 'rank' | 'total'>>()
  for (const r of rows) {
    if (r.relay || !r.athlete_id || r.place > 3) continue
    const p = people.get(r.athlete_id) ?? {
      athleteId: r.athlete_id,
      name: listName(r.first_name ?? '', r.last_name ?? ''),
      club: r.club,
      countryCode: r.country_code,
      medals: [0, 0, 0] as Medals,
    }
    p.medals[r.place - 1]!++
    people.set(r.athlete_id, p)
  }
  return rankBy([...people.values()], (p) => p.name).map((p) => ({ ...p, total: total(p.medals) }))
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** 6.5 stays 6.5, 7 stays 7. */
export const formatPoints = (n: number) => String(round2(n))

/**
 * Points of every athlete, added up over their finals. Athletes who tie share the points of the places they cover: a
 * tie for 2nd under 8-7-6 gives each (7 + 6) / 2 = 6.5. Equal totals share the rank.
 */
function pointsTable(rows: Placed[], table: readonly number[]): PointsStanding[] {
  const tied = new Map<string, number>()
  const key = (r: Placed) => `${r.round_id}|${r.place}`
  for (const r of rows) tied.set(key(r), (tied.get(key(r)) ?? 0) + 1)
  const people = new Map<string, Omit<PointsStanding, 'rank'>>()
  for (const r of rows) {
    if (r.relay || !r.athlete_id) continue
    const n = tied.get(key(r))!
    const points = table.slice(r.place - 1, r.place - 1 + n).reduce((a, b) => a + b, 0) / n
    if (points === 0) continue
    const p = people.get(r.athlete_id) ?? {
      athleteId: r.athlete_id,
      name: listName(r.first_name ?? '', r.last_name ?? ''),
      club: r.club,
      countryCode: r.country_code,
      points: 0,
      events: [],
    }
    p.points += points
    p.events.push({ name: r.event_name, points })
    people.set(r.athlete_id, p)
  }
  const sorted = [...people.values()].map((p) => ({ ...p, points: round2(p.points) })).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
  return sorted.map((p) => ({ ...p, rank: sorted.findIndex((q) => q.points === p.points) + 1 }))
}

/**
 * The medal table of a meet: team tables for overall, women and men (mixed events count in overall only), then one
 * per age group (all sexes), and the athletes with the most medals and with the most points (`table`: points per place)
 * among women and among men. Relays win for teams only.
 */
export function buildStandings(rows: ScoringRow[], table: readonly number[]): Standings {
  const byRound = new Map<string, ScoringRow[]>()
  for (const r of rows) byRound.set(r.round_id, [...(byRound.get(r.round_id) ?? []), r])
  const placed: Placed[] = []
  for (const finalRows of byRound.values()) {
    const places = new Map(placeFinal(finalRows, finalRows[0]!.result_type).map((s) => [s.entryId, s]))
    for (const r of finalRows) {
      const s = places.get(r.entry_id)
      if (s) placed.push({ ...r, ...s })
    }
  }

  const groups = [...new Map(
    placed
      .filter((r) => r.age_group)
      .sort((a, b) => (a.age_group_order ?? 0) - (b.age_group_order ?? 0) || a.age_group!.localeCompare(b.age_group!))
      .map((r) => [r.age_group!, r.age_group!] as const),
  ).keys()]

  const tables: StandingsTable[] = [
    { key: 'overall', title: 'Overall', teams: teamTable(placed) },
    { key: 'women', title: 'Women', teams: teamTable(placed.filter((r) => r.sex === 'women')) },
    { key: 'men', title: 'Men', teams: teamTable(placed.filter((r) => r.sex === 'men')) },
    ...groups.map((g) => ({ key: `age:${g}`, title: g, teams: teamTable(placed.filter((r) => r.age_group === g)) })),
  ].filter((t) => t.teams.length > 0)

  const women = placed.filter((r) => r.sex === 'women')
  const men = placed.filter((r) => r.sex === 'men')
  return {
    tables,
    medallists: { women: medallistTable(women), men: medallistTable(men) },
    points: { women: pointsTable(women, table), men: pointsTable(men, table) },
    finals: byRound.size,
  }
}
