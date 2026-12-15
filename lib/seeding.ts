// Seeding a round from entry marks. The result is saved whole by public.save_start_list()
// (migration 20261217000000_start_lists).
//
// 1. Rank: athletes with an entry mark, best first; then those without one, in an order drawn by lot.
// 2. Heats: the ranking is dealt across heats in a zigzag (1, 2, 3, 3, 2, 1, …) so heats are equally strong.
// 3. Places in each heat:
//    - lane events, drawn by lot: the middle lanes are used first, and athletes are drawn into them;
//    - lane events, ranked (finals): as World Athletics does with eight lanes, the best four are drawn into
//      lanes 3–6, the next two into 7–8 and the last two into 1–2 (the middle grows with more lanes);
//    - everything else: the running or competing order is drawn by lot.

export type ResultKind = 'time' | 'distance' | 'height' | 'points'
export type LaneDraw = 'lot' | 'ranked'
export type SeedAthlete = { entryId: string; mark: string | null }
export type SeedPlan = { heats: number; lanes: number | null; laneDraw: LaneDraw; result: ResultKind }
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

/** The `count` lanes nearest the middle of a track with `lanes` lanes, lowest first. */
export function middleLanes(lanes: number, count: number): number[] {
  const centre = (lanes + 1) / 2
  return Array.from({ length: lanes }, (_, i) => i + 1)
    .sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre) || a - b)
    .slice(0, count)
    .sort((a, b) => a - b)
}

/** Ranked lane draw for one heat (athletes best first). */
function rankedLanes(heat: SeedAthlete[], lanes: number[], rng: () => number): Placement[] {
  const k = heat.length
  if (k <= 4) return draw(heat, lanes, rng)
  const below = lanes.slice(0, 2)
  const above = lanes.slice(k - 2)
  const middle = lanes.slice(2, k - 2)
  return [
    ...draw(heat.slice(0, middle.length), middle, rng),
    ...draw(heat.slice(middle.length, middle.length + 2), above, rng),
    ...draw(heat.slice(middle.length + 2), below, rng),
  ]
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
  return placeRanking(athletes, rank(athletes, plan.result, rng), plan, rng)
}

/**
 * Seeds a later round from a ranking already made (entry ids, best first), such as the qualifiers of the round
 * before: spread across heats the same way, then lanes or order as for the first round.
 */
export function seedRanking(ranked: string[], plan: Omit<SeedPlan, 'result'>, rng: () => number = Math.random): SeedResult {
  const athletes = ranked.map((entryId) => ({ entryId, mark: null }))
  return placeRanking(athletes, athletes, plan, rng)
}

function placeRanking(athletes: SeedAthlete[], ranked: SeedAthlete[], plan: Omit<SeedPlan, 'result'>, rng: () => number): SeedResult {
  const n = athletes.length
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
    if (plan.heats * plan.lanes < n) {
      return {
        ok: false,
        field: 'heats',
        message: `${n} athletes need at least ${Math.ceil(n / plan.lanes)} heats of ${plan.lanes} lanes.`,
      }
    }
  }

  const groups = serpentine(ranked, plan.heats)
  const heats = groups.map((heat) => {
    if (plan.lanes === null) return draw(heat, heat.map((_, i) => i + 1), rng)
    const lanes = middleLanes(plan.lanes, heat.length)
    return plan.laneDraw === 'ranked' ? rankedLanes(heat, lanes, rng) : draw(heat, lanes, rng)
  })
  return { ok: true, heats: heats.map((h) => [...h].sort((a, b) => a.position - b.position)) }
}

/** Where a late addition goes: the free lane nearest the middle, or the end of the order. */
export function nextFreePosition(taken: number[], lanes: number | null): number | null {
  if (lanes === null) return Math.max(0, ...taken) + 1
  const free = middleLanes(lanes, lanes)
    .sort((a, b) => Math.abs(a - (lanes + 1) / 2) - Math.abs(b - (lanes + 1) / 2) || a - b)
    .find((lane) => !taken.includes(lane))
  return free ?? null
}
