// Results: reading and showing marks, placing athletes in a heat, and working out who goes through to the next round.
// Stored marks are whole numbers (migration 20261218000000_results): milliseconds for times, centimetres for
// distances and heights, points for combined events.

export type ResultKind = 'time' | 'distance' | 'height' | 'points'
export type ResultStatus = 'ok' | 'dns' | 'dnf' | 'dq' | 'nm'
/**
 * tiebreak (field events, saved with the result): distance = the athlete's other marks, best first (higher wins);
 * height = failures at the best height, then total failures (lower wins). See lib/field.ts.
 */
export type Result = { entryId: string; status: ResultStatus; mark: number | null; tiebreak?: number[] | null }

export const STATUS_LABEL: Record<ResultStatus, string> = {
  ok: 'Result',
  dnf: 'DNF',
  dns: 'DNS',
  dq: 'DQ',
  nm: 'NM',
}
export const STATUS_MEANING: Record<Exclude<ResultStatus, 'ok'>, string> = {
  dnf: 'Did not finish',
  dns: 'Did not start',
  dq: 'Disqualified',
  nm: 'No valid mark',
}

/** The statuses officials can choose: races have finishers and DNF; field events have marks and NM. */
export function statusesFor(kind: ResultKind): ResultStatus[] {
  return kind === 'distance' || kind === 'height' ? ['ok', 'nm', 'dns', 'dq'] : ['ok', 'dnf', 'dns', 'dq']
}

export function isResultStatus(v: string): v is ResultStatus {
  return v in STATUS_LABEL
}

/** What a mark looks like, for placeholders and error messages. */
export const MARK_EXAMPLE: Record<ResultKind, string> = {
  time: '10.85 or 1:52.34',
  distance: '7.45',
  height: '2.10',
  points: '7032',
}

type Parsed = { ok: true; value: number } | { ok: false; message: string }

/** "10.85" → 10850 ms, "1:52.34" → 112340, "2:10:05" → 7805000; "7.45" m → 745 cm; "7032" points. */
export function parseMark(raw: string, kind: ResultKind): Parsed {
  const text = raw.trim().replace(',', '.')
  const bad: Parsed = { ok: false, message: `Write it like ${MARK_EXAMPLE[kind]}.` }
  if (kind === 'time') {
    const m = /^(?:(\d{1,2}):)?(?:(\d{1,2}):)?(\d{1,5})(?:\.(\d{1,3}))?$/.exec(text)
    if (!m) return bad
    const [, a, b, secs, frac = ''] = m
    const hours = a !== undefined && b !== undefined ? Number(a) : 0
    const minutes = b !== undefined ? Number(b) : a !== undefined ? Number(a) : 0
    const seconds = Number(secs)
    if ((a !== undefined || b !== undefined) && seconds >= 60) return bad
    if (a !== undefined && b !== undefined && minutes >= 60) return bad
    const ms = ((hours * 60 + minutes) * 60 + seconds) * 1000 + Number(frac.padEnd(3, '0'))
    return ms > 0 ? { ok: true, value: ms } : bad
  }
  if (kind === 'points') {
    if (!/^\d{1,5}$/.test(text)) return bad
    return { ok: true, value: Number(text) }
  }
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return bad
  const cm = Math.round(Number(text) * 100)
  if (cm <= 0) return bad
  if (kind === 'height' && cm > 700) return { ok: false, message: 'That is higher than any jump. Check the mark.' }
  if (kind === 'distance' && cm > 10000) return { ok: false, message: 'That is further than any throw. Check the mark.' }
  return { ok: true, value: cm }
}

function clock(totalSeconds: number, decimals: string): string {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  const ss = h > 0 || m > 0 ? String(s).padStart(2, '0') : String(s)
  const tail = decimals ? `.${decimals}` : ''
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}${tail}`
  if (m > 0) return `${m}:${ss}${tail}`
  return `${ss}${tail}`
}

/**
 * How a mark is shown. Times are rounded up to the hundredth, as World Athletics does with fully automatic timing,
 * and to the whole second for road races. `exact` keeps every stored digit, for edit fields.
 */
export function formatMark(value: number, kind: ResultKind, opts: { exact?: boolean; road?: boolean } = {}): string {
  if (kind === 'points') return String(value)
  if (kind !== 'time') return (value / 100).toFixed(2)
  if (opts.exact) {
    const whole = Math.floor(value / 1000)
    const ms = value % 1000
    const decimals = ms === 0 ? '00' : ms % 10 === 0 ? String(ms / 10).padStart(2, '0') : String(ms).padStart(3, '0')
    return clock(whole, decimals)
  }
  if (opts.road) return clock(Math.ceil(value / 1000), '')
  const cs = Math.ceil(value / 10)
  return clock(Math.floor(cs / 100), String(cs % 100).padStart(2, '0'))
}

/** Wind in metres per second: "+1.2", "-0.4", "1.2"; empty means no reading. */
export function parseWind(raw: string): { ok: true; value: number | null } | { ok: false; message: string } {
  const text = raw.trim().replace(',', '.')
  if (text === '') return { ok: true, value: null }
  if (!/^[+-]?\d(\.\d)?$/.test(text)) return { ok: false, message: 'Write it like +1.2 or -0.4.' }
  return { ok: true, value: Number(text) }
}

export function formatWind(w: number | null): string {
  if (w === null) return ''
  return `${w < 0 ? '−' : '+'}${Math.abs(w).toFixed(1)}`
}

/** For edit fields: plain ASCII, so it parses back unchanged. */
export function windInput(w: number | null): string {
  return w === null ? '' : `${w < 0 ? '-' : '+'}${Math.abs(w).toFixed(1)}`
}

const better = (kind: ResultKind) => (a: number, b: number) => (kind === 'time' ? a - b : b - a)

/** Distance: the next-best marks decide, a missing one losing. Height: fewer failures win. */
function compareTiebreak(kind: ResultKind, a: number[] | null | undefined, b: number[] | null | undefined): number {
  if (kind !== 'distance' && kind !== 'height') return 0
  const x = a ?? []
  const y = b ?? []
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i]
    const q = y[i]
    if (p === q) continue
    if (kind === 'height') return (p ?? 0) - (q ?? 0)
    if (p === undefined) return 1
    if (q === undefined) return -1
    return q - p
  }
  return 0
}

/** Best first; 0 means the two share a place. Both must have a mark. */
export function compareResults(kind: ResultKind) {
  return (a: Result, b: Result) => better(kind)(a.mark!, b.mark!) || compareTiebreak(kind, a.tiebreak, b.tiebreak)
}

/** Places of the athletes with a result: equal results share a place, and the next place is skipped (1, 2, 2, 4). */
export function placeResults(results: Result[], kind: ResultKind): Map<string, number> {
  const cmp = compareResults(kind)
  const marked = results.filter((r) => r.status === 'ok' && r.mark !== null).sort(cmp)
  const places = new Map<string, number>()
  marked.forEach((r, i) => {
    const prev = marked[i - 1]
    places.set(r.entryId, prev && cmp(prev, r) === 0 ? places.get(prev.entryId)! : i + 1)
  })
  return places
}

const STATUS_ORDER: Record<ResultStatus, number> = { ok: 0, nm: 1, dnf: 2, dq: 3, dns: 4 }

/** Results in finishing order: placed athletes first, then NM, DNF, DQ and DNS. */
export function finishingOrder<T extends Result>(results: T[], kind: ResultKind): T[] {
  const places = placeResults(results, kind)
  return [...results].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (places.get(a.entryId) ?? 0) - (places.get(b.entryId) ?? 0),
  )
}

export type Qualification = {
  /** Q: through on place in their heat; q: through on the mark among the rest. */
  marks: Map<string, 'Q' | 'q'>
  /** Everyone through, best first, for seeding the next round: Q by place then mark, then q by mark. */
  ranking: string[]
}

/**
 * Who goes through. The first `byPlace` of every heat (Q), then the `byTime` best marks among the others (q).
 * Athletes tied with the last qualifier also go through; the organizer can add heats or lanes if needed.
 */
export function qualify(heats: Result[][], kind: ResultKind, byPlace: number | null, byTime: number | null): Qualification {
  const cmp = compareResults(kind)
  const marks = new Map<string, 'Q' | 'q'>()
  const byPlaceList: (Result & { place: number })[] = []
  const rest: Result[] = []

  for (const heat of heats) {
    const places = placeResults(heat, kind)
    for (const r of heat) {
      const place = places.get(r.entryId)
      if (place === undefined || r.mark === null) continue
      if (byPlace && place <= byPlace) byPlaceList.push({ ...r, place })
      else rest.push(r)
    }
  }
  byPlaceList.sort((a, b) => a.place - b.place || cmp(a, b))
  for (const x of byPlaceList) marks.set(x.entryId, 'Q')

  rest.sort(cmp)
  const timeList: string[] = []
  if (byTime) {
    for (let i = 0; i < rest.length; i++) {
      const x = rest[i]!
      if (i >= byTime && cmp(x, rest[byTime - 1]!) !== 0) break
      marks.set(x.entryId, 'q')
      timeList.push(x.entryId)
    }
  }
  return { marks, ranking: [...byPlaceList.map((x) => x.entryId), ...timeList] }
}

/** An athlete's best marks before a round, from public.round_bests: all-time (pb) and this calendar year (sb). */
export type Bests = { pb: number | null; sb: number | null }

/** Faster than +2.0 m/s behind counts as wind-aided: such a mark is no PB or SB. */
export const WIND_LIMIT = 2.0

/**
 * PB when a mark beats every earlier legal mark; SB when it beats this year's, or is the first of a year after earlier
 * ones. Nothing for a first-ever mark (no earlier one to beat) or a wind-aided one.
 */
export function bestLabel(mark: number | null, bests: Bests | undefined, kind: ResultKind, aided = false): 'PB' | 'SB' | null {
  if (mark === null || !bests || bests.pb === null || aided) return null
  const beats = (other: number) => better(kind)(mark, other) < 0
  if (beats(bests.pb)) return 'PB'
  if (bests.sb === null || beats(bests.sb)) return 'SB'
  return null
}
