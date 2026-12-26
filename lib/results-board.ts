// The public results board: a round's heats, each as a start list until results arrive, then in finishing order.
// Built from public.public_round_heats rows (migration 20261219000000_public_results). Pure, so it is unit-tested.
import { listName, type AthleteSex } from '@/lib/athletes'
import { roundRecordFlags, type RecordMark } from '@/lib/records'
import { WIND_LIMIT, bestLabel, placeResults, qualify, type Bests, type ResultKind, type ResultStatus } from '@/lib/results'

export type BoardRow = {
  heat_id: string
  heat_number: number
  lanes: number | null
  heat_wind: number | null
  official: boolean
  corrected: boolean
  official_at: string | null
  entry_id: string
  position: number
  bib: number | null
  first_name: string | null
  last_name: string | null
  club: string | null
  country_code: string | null
  /** Relay teams: the team name and its four runners (migration 20261224000000). */
  team_name?: string | null
  runners?: string | null
  scratched: boolean
  status: ResultStatus | null
  mark: number | null
  wind: number | null
  /** Field events: how ties on the mark are broken (lib/results.ts Result). */
  tiebreak?: number[] | null
  /** Missing for a team. */
  sex?: AthleteSex | null
  /** When it has a time of its own, different from the round's. */
  heat_starts_at?: string | null
  /** Who goes through, when chosen by hand (lib/results.ts Result), and the reaction time in ms. */
  advance?: string | null
  reaction?: number | null
}

/**
 * start-list: no results yet. provisional: results in, not yet approved. review: was official, changed since and
 * waiting to be approved again. official: approved. corrected: approved again after a correction.
 */
export type HeatState = 'start-list' | 'provisional' | 'review' | 'official' | 'corrected'

export type BoardAthlete = {
  entryId: string
  position: number
  bib: number | null
  /** "Ada OKON" or the relay team name. */
  name: string
  /** The club, or a relay team's runners. */
  club: string | null
  countryCode: string | null
  /** For the colour of the name; null for a team. */
  sex: AthleteSex | null
  scratched: boolean
  status: ResultStatus | null
  mark: number | null
  tiebreak: number[] | null
  wind: number | null
  /** A record this mark breaks ("MR") or equals ("=MR"), from lib/records.ts. */
  record?: string | null
  place: number | null
  qualifier: 'Q' | 'q' | null
  /** Bests before this round, and whether this round's mark is a new one. */
  pb: number | null
  sb: number | null
  best: 'PB' | 'SB' | null
  reaction?: number | null
}

export type BoardHeat = {
  id: string
  number: number
  lanes: number | null
  /** Only when the heat has a time of its own. */
  startsAt: string | null
  wind: number | null
  state: HeatState
  officialAt: string | null
  athletes: BoardAthlete[]
}

const STATUS_ORDER: Record<ResultStatus, number> = { ok: 0, nm: 1, dnf: 2, dq: 3, dns: 4 }

function stateOf(rows: BoardRow[]): HeatState {
  const first = rows[0]!
  if (first.official) return first.corrected ? 'corrected' : 'official'
  if (!rows.some((r) => r.status !== null)) return 'start-list'
  return first.corrected ? 'review' : 'provisional'
}

/**
 * Groups rows into heats. Q (through on place) shows as soon as a heat has results; q (through on time or mark) only
 * once every athlete in every heat of the round has a result, since until then it can still change.
 */
export function buildBoard(
  rows: BoardRow[],
  kind: ResultKind,
  byPlace: number | null,
  byTime: number | null,
  /** Bests per entry (public.round_bests), and where the wind reading lives for this event, if it is measured. */
  bests: { of?: Map<string, Bests>; wind?: 'heat' | 'athlete' | null; records?: readonly RecordMark[] } = {},
): BoardHeat[] {
  const byHeat = new Map<string, BoardRow[]>()
  for (const r of rows) byHeat.set(r.heat_id, [...(byHeat.get(r.heat_id) ?? []), r])

  const results = [...byHeat.values()].map((heat) =>
    heat.flatMap((r) => (r.status ? [{ entryId: r.entry_id, status: r.status, mark: r.mark, tiebreak: r.tiebreak, advance: r.advance }] : [])),
  )
  const roundComplete = rows.length > 0 && rows.every((r) => r.status !== null)
  const { marks } = qualify(results, kind, byPlace, byTime)
  const windOf = (r: BoardRow) => (bests.wind === 'heat' ? r.heat_wind : bests.wind === 'athlete' ? r.wind : null)
  const recordOf = roundRecordFlags(
    rows.filter((r) => r.status === 'ok').map((r) => ({ entryId: r.entry_id, mark: r.mark, wind: windOf(r) })),
    kind,
    bests.records ?? [],
  )

  return [...byHeat.values()]
    .map((heat, i) => {
      const places = placeResults(results[i]!, kind)
      const state = stateOf(heat)
      const athletes: BoardAthlete[] = heat.map((r) => {
        const q = marks.get(r.entry_id) ?? null
        const b = bests.of?.get(r.entry_id)
        return {
          entryId: r.entry_id,
          position: r.position,
          bib: r.bib,
          name: r.team_name ?? listName(r.first_name ?? '', r.last_name ?? ''),
          club: r.team_name ? (r.runners ?? 'Runners to be confirmed') : r.club,
          countryCode: r.country_code,
          sex: r.sex ?? null,
          scratched: r.scratched,
          status: r.status,
          mark: r.mark,
          tiebreak: r.tiebreak ?? null,
          wind: r.wind,
          place: places.get(r.entry_id) ?? null,
          qualifier: q === 'Q' || (q === 'q' && (roundComplete || r.advance === 'q')) ? q : null,
          pb: b?.pb ?? null,
          sb: b?.sb ?? null,
          best: r.status === 'ok' ? bestLabel(r.mark, b, kind, (windOf(r) ?? 0) > WIND_LIMIT) : null,
          record: recordOf.get(r.entry_id) ?? null,
          reaction: r.reaction ?? null,
        }
      })
      // A start list runs in lane or order; results in finishing order, with athletes still to come after the placed ones.
      const rank = (a: BoardAthlete) => (state === 'start-list' ? 0 : a.status === null ? 0.5 : STATUS_ORDER[a.status])
      athletes.sort((a, b) => rank(a) - rank(b) || (a.place ?? 0) - (b.place ?? 0) || a.position - b.position)
      const first = heat[0]!
      return {
        id: first.heat_id,
        number: first.heat_number,
        lanes: first.lanes,
        wind: first.heat_wind,
        startsAt: first.heat_starts_at ?? null,
        state,
        officialAt: first.official_at,
        athletes,
      }
    })
    .sort((a, b) => a.number - b.number)
}

/** How far a round has got, for the list of rounds. */
export function roundState(p: { heats: number; started: number; official: number } | undefined): 'none' | 'start-list' | 'live' | 'official' {
  if (!p || p.heats === 0) return 'none'
  if (p.official === p.heats) return 'official'
  if (p.started > 0) return 'live'
  return 'start-list'
}

/** `from`: in an event summary, the round and heat the mark is from. */
export type SummaryAthlete = BoardAthlete & { status: ResultStatus; heat: number; rank: number | null; from?: string }

/**
 * The round summary: everyone with a result, across all heats, ranked by mark (ties share a rank), then NM, DNF, DQ
 * and DNS. Q and q come from the heats, so they stay what each heat earned.
 */
export function roundSummary(heats: BoardHeat[], kind: ResultKind): SummaryAthlete[] {
  const all = heats.flatMap((h) => h.athletes.flatMap((a) => (a.status ? [{ ...a, status: a.status, heat: h.number }] : [])))
  const ranks = placeResults(all.map((a) => ({ entryId: a.entryId, status: a.status, mark: a.mark, tiebreak: a.tiebreak })), kind)
  return all
    .map((a) => ({ ...a, rank: ranks.get(a.entryId) ?? null }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.rank ?? 0) - (b.rank ?? 0) || a.heat - b.heat)
}

/**
 * The whole event in one ranking (`rounds` in running order): everyone in the last round by their result there, then those
 * who went out in the round before, and so on. Each athlete counts once, with the mark of the last round they have a
 * result in. Who has no mark there (DNF, DQ, DNS) comes last without a rank.
 */
export function eventSummary(rounds: { heats: BoardHeat[]; nameOf: (heat: number) => string }[], kind: ResultKind): SummaryAthlete[] {
  const seen = new Set<string>()
  const ranked: SummaryAthlete[] = []
  const unranked: SummaryAthlete[] = []
  for (const { heats, nameOf } of [...rounds].reverse()) {
    const out = roundSummary(heats, kind).filter((a) => !seen.has(a.entryId))
    const placed = out.filter((a) => a.rank !== null)
    const before = ranked.length
    for (const a of out) {
      seen.add(a.entryId)
      const row = { ...a, from: nameOf(a.heat) }
      if (a.rank === null) unranked.push({ ...row })
      else ranked.push({ ...row, rank: before + placed.findIndex((p) => p.rank === a.rank) + 1 })
    }
  }
  return [...ranked, ...unranked]
}
