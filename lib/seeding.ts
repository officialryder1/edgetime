// Seeding a round from entry marks. The result is saved whole by public.save_start_list()
// (migration 20261217000000_start_lists).
//
// It follows World Athletics Technical Rules 20.3 and 20.4:
// 1. Rank: athletes with an entry mark, best first; then those without one, in an order drawn by lot.
// 2. Heats: the ranking is dealt across heats in a zigzag (1, 2, 3, 3, 2, 1, …) so heats are equally strong, clubmates
//    are kept apart where a swap of equally ranked athletes does it, and the order of the heats is drawn by lot.
// 3. Places in each heat:
//    - lane events, by lot (first rounds) or ranked (later rounds): LANE_GROUPS, with the inside lanes free;
//    - everything else: the running or competing order is drawn by lot.
// Swimming differs: the fastest are in the last heats and in the middle lanes (circleHeats, `water`).

export type ResultKind = 'time' | 'distance' | 'height' | 'points'
export type LaneDraw = 'lot' | 'ranked'
/** Where a race in lanes starts: a straight race, 200m and 300m, or 400m and longer and relays. `water`: swimming, rowing and canoeing, best in the middle. */
export type Track = 'straight' | 'bend' | 'oval' | 'water'
export type SeedAthlete = { entryId: string; mark: string | null; team?: string | null }
export type SeedPlan = { heats: number; lanes: number | null; laneDraw: LaneDraw; track: Track; result: ResultKind; /** Two: the 800m with more athletes than lanes. */ perLane?: 1 | 2; /** Swimming: how many of the last heats share the fastest, see circleOf. */ circle?: 2 | 3 }
/** `position`: the lane or order; 2.1 and 2.2 are the two athletes of lane 2. */
export type Placement = { entryId: string; position: number }

export const MAX_LANES = 12
export const MAX_HEATS = 99

/** "10.45" → 10.45, "1:52.30" → 112.3, "2:10:05" → 7805. Null if it is not a mark. */
export function markValue(mark: string | null): number | null {
  if (!mark) return null
  if (!/^[0-9]{1,5}(:[0-9]{2}){0,2}(\.[0-9]{1,2})?$/.test(mark)) return null
  return mark.split(':').reduce((total, part) => total * 60 + Number(part), 0)
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Best first: lower times, higher distances, heights and points. Athletes without a mark follow, drawn by lot. */
export function rank(athletes: SeedAthlete[], result: ResultKind, rng: () => number = Math.random): SeedAthlete[] {
  const lowerIsBetter = result === 'time'
  const marked = athletes
    .map((a) => ({ a, v: markValue(a.mark) }))
    .filter((x): x is { a: SeedAthlete; v: number } => x.v !== null)
    .sort((x, y) => (lowerIsBetter ? x.v - y.v : y.v - x.v))
    .map((x) => x.a)
  const unmarked = athletes.filter((a) => markValue(a.mark) === null)
  return [...marked, ...shuffle(unmarked, rng)]
}

/** Deals a ranking across heats: 1, 2, 3, 3, 2, 1, 1, 2, 3, … */
export function serpentine<T>(ranked: T[], heats: number): T[][] {
  const out: T[][] = Array.from({ length: heats }, () => [])
  ranked.forEach((item, i) => {
    const row = Math.floor(i / heats)
    const col = i % heats
    out[row % 2 === 0 ? col : heats - 1 - col]!.push(item)
  })
  return out
}

/** Swimming in lanes puts the fastest in the last heats: three of them, or two in 400m and longer (World Aquatics, Swimming Rules 3.2.4). Undefined for every other race. */
export const circleOf = (def: Distance & { uses_lanes: boolean }): 2 | 3 | undefined =>
  def.sport !== 'swimming' || !def.uses_lanes ? undefined : def.category !== 'relay' && (def.distance_m ?? 0) >= 400 ? 2 : 3

/** The last `circle` heats take the fastest in turn, the last heat first; each heat before them takes the next fastest. No heat gets fewer than three while there are enough swimmers. */
export function circleHeats<T>(ranked: T[], heats: number, lanes: number, circle: number): T[][] {
  const out: T[][] = Array.from({ length: heats }, () => [])
  const least = Math.min(3, Math.floor(ranked.length / heats))
  const last = Math.min(circle, heats)
  let from = Math.min(last * lanes, ranked.length - least * (heats - last))
  ranked.slice(0, from).forEach((item, i) => out[heats - 1 - (i % last)]!.push(item))
  for (let h = heats - last - 1; h >= 0; h--) {
    const size = Math.min(lanes, ranked.length - from - least * h)
    out[h] = ranked.slice(from, (from += size))
  }
  return out
}

/** Lanes by rank for eight and nine lanes: the best athletes are drawn into the first group, the next into the second. */
const LANE_GROUPS: Record<Exclude<Track, 'water'>, Record<8 | 9, number[][]>> = {
  straight: { 8: [[3, 4, 5, 6], [2, 7], [1, 8]], 9: [[4, 5, 6], [3, 7], [2, 8], [1, 9]] },
  bend: { 8: [[5, 6, 7], [3, 4, 8], [1, 2]], 9: [[5, 6, 7, 8], [3, 4, 9], [1, 2]] },
  oval: { 8: [[4, 5, 6, 7], [3, 8], [1, 2]], 9: [[5, 6, 7], [4, 8], [3, 9], [1, 2]] },
}

type Distance = { code: string; category: string; distance_m: number | null; sport: string }

export const onWater = (def: { sport: string }) => ['swimming', 'rowing', 'canoeing'].includes(def.sport)

export const trackOf = (def: Distance): Track => {
  if (onWater(def)) return 'water'
  if (def.code === 'ShuttleHR') return 'straight'
  const metres = def.distance_m ?? 0
  return def.category === 'relay' || metres >= 400 ? 'oval' : metres > 120 ? 'bend' : 'straight'
}

/** An 800m in lanes may have two athletes in one (Technical Rule 20.4, note i). The database has the same rule (guard_heat_assignment). */
export const sharesLanes = (def: Distance & { uses_lanes: boolean }) => def.uses_lanes && def.category === 'middle_distance' && def.distance_m === 800

/** Races over 400 m, relays in lanes aside: later rounds are seeded by best time, not by place (Technical Rule 20.3.2). On water every later round is. */
export const seedsByTime = (def: Distance & { result_type: string; uses_lanes: boolean }) =>
  def.result_type === 'time' && (onWater(def) || (!(def.category === 'relay' && def.uses_lanes) && (def.distance_m ?? Infinity) > 400))

/**
 * The lanes for `athletes` athletes, in groups, best first. Other track sizes shift the table: a straight keeps its
 * middle, a bend its outside. Up to eight athletes on a wider oval use its outer eight lanes as an eight-lane track.
 */
export function laneGroups(track: Track, lanes: number, athletes: number): number[][] {
  // Eight lanes: 4, 5, 3, 6, 2, 7, 1, 8.
  if (track === 'water') return Array.from({ length: Math.min(athletes, lanes) }, (_, i) => middleLanes(lanes, i + 1).filter((l) => !middleLanes(lanes, i).includes(l)))
  const straight = track === 'straight'
  const base = (straight ? lanes % 2 === 1 : athletes > 8) ? 9 : 8
  const shift = straight ? (lanes - base) / 2 : lanes - base
  const extra = Array.from({ length: Math.max(shift, 0) }, (_, i) => (straight ? [shift - i, lanes + 1 - shift + i] : [shift - i]))
  let left = athletes
  return [...LANE_GROUPS[track][base].map((g) => g.map((l) => l + shift).filter((l) => l >= 1 && l <= lanes)), ...extra]
    .map((g) => {
      // A group that is not full leaves its inside lanes free.
      const used = g.slice(Math.max(g.length - left, 0))
      left -= used.length
      return used
    })
    .filter((g) => g.length > 0)
}

/** Keeps clubmates in different heats, by swapping athletes of the same row of the zigzag, so heats stay equally strong. */
function separateTeams(heats: SeedAthlete[][]): SeedAthlete[][] {
  const out = heats.map((h) => [...h])
  const mates = (heat: number, row: number, a: SeedAthlete) => (a.team ? out[heat]!.slice(0, row).filter((x) => x.team === a.team).length : 0)
  for (let row = 1; row < Math.max(...out.map((h) => h.length)); row++) {
    for (let h = 0; h < out.length; h++) {
      const a = out[h]![row]
      if (!a || mates(h, row, a) === 0) continue
      const other = out
        .map((heat, j) => ({ j, b: heat[row] }))
        .filter((x): x is { j: number; b: SeedAthlete } => x.j !== h && x.b !== undefined)
        .sort((x, y) => Math.abs(x.j - h) - Math.abs(y.j - h))
        .find(({ j, b }) => mates(j, row, a) + mates(h, row, b) < mates(h, row, a) + mates(j, row, b))
      if (other) [out[h]![row], out[other.j]![row]] = [other.b, a]
    }
  }
  return out
}

/** The `count` lanes nearest the middle of a track with `lanes` lanes, lowest first. */
export function middleLanes(lanes: number, count: number): number[] {
  const centre = (lanes + 1) / 2
  return Array.from({ length: lanes }, (_, i) => i + 1)
    .sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre) || a - b)
    .slice(0, count)
    .sort((a, b) => a - b)
}

/** Ranked lane draw for one heat (athletes best first). */
function rankedLanes(heat: SeedAthlete[], groups: number[][], rng: () => number): Placement[] {
  let from = 0
  return groups.flatMap((g) => draw(heat.slice(from, (from += g.length)), g, rng))
}

function draw(athletes: SeedAthlete[], positions: number[], rng: () => number): Placement[] {
  const drawn = shuffle(positions, rng)
  return athletes.map((a, i) => ({ entryId: a.entryId, position: drawn[i]! }))
}

/** A sensible number of heats: as few as the lanes allow; otherwise one, or groups of about 16. */
export function suggestHeats(athletes: number, lanes: number | null): number {
  if (athletes === 0) return 1
  if (lanes) return Math.ceil(athletes / lanes)
  return athletes <= 20 ? 1 : Math.ceil(athletes / 16)
}

type SeedResult = { ok: true; heats: Placement[][] } | { ok: false; field: 'heats' | 'lanes'; message: string }

export function seed(athletes: SeedAthlete[], plan: SeedPlan, rng: () => number = Math.random): SeedResult {
  return seedRanking(rank(athletes, plan.result, rng), plan, rng)
}

/** Seeds a round from a ranking already made, best first, such as the qualifiers of the round before. */
export function seedRanking(ranked: SeedAthlete[], plan: Omit<SeedPlan, 'result'>, rng: () => number = Math.random): SeedResult {
  const n = ranked.length
  if (!Number.isInteger(plan.heats) || plan.heats < 1 || plan.heats > MAX_HEATS) {
    return { ok: false, field: 'heats', message: `Use a whole number from 1 to ${MAX_HEATS}.` }
  }
  if (plan.heats > n) {
    return { ok: false, field: 'heats', message: `There ${n === 1 ? 'is 1 athlete' : `are ${n} athletes`}, so use at most ${Math.max(n, 1)}.` }
  }
  if (plan.lanes !== null) {
    if (!Number.isInteger(plan.lanes) || plan.lanes < 1 || plan.lanes > MAX_LANES) {
      return { ok: false, field: 'lanes', message: `Use a whole number from 1 to ${MAX_LANES}.` }
    }
    const places = plan.lanes * (plan.perLane ?? 1)
    if (plan.heats * places < n) {
      return {
        ok: false,
        field: 'heats',
        message: `${n} athletes need at least ${Math.ceil(n / places)} ${n > places ? 'heats' : 'heat'} of ${plan.lanes} lanes${plan.perLane === 2 ? ', two in a lane' : ''}.`,
      }
    }
  }

  const dealt = plan.circle && plan.lanes !== null ? circleHeats(ranked, plan.heats, plan.lanes, plan.circle) : shuffle(separateTeams(serpentine(ranked, plan.heats)), rng)
  const heats = dealt.map((heat) => {
    if (plan.lanes === null) return draw(heat, heat.map((_, i) => i + 1), rng)
    // More athletes than lanes: the outside lanes take two.
    const lanes = plan.lanes
    const groups = laneGroups(plan.track, lanes, Math.min(heat.length, lanes)).map((g) => g.flatMap((l) => (l > 2 * lanes - heat.length ? [half(l, 1), half(l, 2)] : [l])))
    return plan.laneDraw === 'ranked' ? rankedLanes(heat, groups, rng) : draw(heat, groups.flat(), rng)
  })
  return { ok: true, heats: heats.map((h) => [...h].sort((a, b) => a.position - b.position)) }
}

/** One of the two places in a lane: 2.1 or 2.2. */
const half = (lane: number, which: 1 | 2) => Number(`${lane}.${which}`)

/** Where a late addition goes: the free lane nearest the middle, or the end of the order. With `shared`, then beside the outermost athlete alone in a lane. */
export function nextFreePosition(taken: number[], lanes: number | null, shared = false): number | null {
  if (lanes === null) return Math.max(0, ...taken) + 1
  const free = middleLanes(lanes, lanes)
    .sort((a, b) => Math.abs(a - (lanes + 1) / 2) - Math.abs(b - (lanes + 1) / 2) || a - b)
    .find((lane) => !taken.some((t) => Math.trunc(t) === lane))
  if (free || !shared) return free ?? null
  const alone = taken.filter((t) => taken.filter((o) => Math.trunc(o) === Math.trunc(t)).length === 1).sort((a, b) => b - a)[0]
  if (alone === undefined) return null
  // The database makes somebody who had the whole lane its first half.
  return half(Math.trunc(alone), alone === half(Math.trunc(alone), 2) ? 1 : 2)
}
