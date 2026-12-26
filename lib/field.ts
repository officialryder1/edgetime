// Field events attempt by attempt (migration 20270104000000_field_attempts). Pure, so it is unit-tested.
// Horizontal (jumps for distance, throws): up to 10 attempts, each a mark, a foul (X), a pass (–) or retired (r).
// Vertical (high jump, pole vault): per bar height a cell like "o", "xo", "xxo", "xxx", "-", "x-", "xx-", "r" or "xr".
import { formatWind, parseMark, parseWind, windInput, type ResultStatus } from '@/lib/results'

export const MAX_ATTEMPTS = 10
/** After this many attempts only the best 8 carry on (World Athletics rule for more than 8 athletes). */
export const ATTEMPTS_BEFORE_CUT = 3
export const FINALISTS = 8

export type Attempt = { outcome: 'mark' | 'foul' | 'pass' | 'retired'; mark: number | null; wind: number | null }
export type FieldResult = { status: ResultStatus; mark: number | null; wind: number | null; tiebreak: number[] | null }

export type Choice = { value: string; label: string }
/** What a box offers besides a mark. */
export const ATTEMPT_CHOICES: Choice[] = [
  { value: 'X', label: 'Foul, no mark' },
  { value: '-', label: 'Skipped (pass)' },
  { value: 'r', label: 'Retired, stops here' },
]
export const BAR_CHOICES: Choice[] = [
  { value: 'o', label: 'Cleared, 1st try' },
  { value: 'xo', label: 'Cleared, 2nd try' },
  { value: 'xxo', label: 'Cleared, 3rd try' },
  { value: 'xxx', label: 'Failed all three' },
  { value: '-', label: 'Skipped (pass)' },
  { value: 'x', label: 'Failed once so far' },
  { value: 'xx', label: 'Failed twice so far' },
  { value: 'x-', label: 'Failed once, then skipped' },
  { value: 'xx-', label: 'Failed twice, then skipped' },
  { value: 'r', label: 'Retired, stops here' },
]

type Read<T> = { ok: true; value: T } | { ok: false; message: string }

/** One attempt box: "7.45" or "7.45 +1.2" (mark and wind), "x" for a foul, "-" for a pass, empty for not yet taken. */
export function readAttempt(raw: string, windMeasured: boolean): Read<Attempt | null> {
  const text = raw.trim().toLowerCase().replace('–', '-')
  if (text === '') return { ok: true, value: null }
  if (text === 'x') return { ok: true, value: { outcome: 'foul', mark: null, wind: null } }
  if (text === '-') return { ok: true, value: { outcome: 'pass', mark: null, wind: null } }
  if (text === 'r') return { ok: true, value: { outcome: 'retired', mark: null, wind: null } }
  const [markText = '', windText = '', ...extra] = text.split(/[\s/]+/)
  if (extra.length) return { ok: false, message: 'Write it like 7.45 +1.2, X for a foul, – for a pass or r for retired.' }
  const mark = parseMark(markText, 'distance')
  if (!mark.ok) return { ok: false, message: `${mark.message} Or X for a foul, – for a pass, r for retired.` }
  if (!windMeasured && windText) return { ok: false, message: 'This event has no wind reading. Enter the mark only.' }
  const wind = parseWind(windText)
  if (!wind.ok) return wind
  return { ok: true, value: { outcome: 'mark', mark: mark.value, wind: wind.value } }
}

/** An attempt as shown in its box and on result boards: "7.45 +1.2", "X", "–". */
export function attemptText(a: Attempt | null, opts: { ascii?: boolean } = {}): string {
  if (!a) return ''
  if (a.outcome === 'foul') return 'X'
  if (a.outcome === 'pass') return opts.ascii ? '-' : '–'
  if (a.outcome === 'retired') return 'r'
  const mark = (a.mark! / 100).toFixed(2)
  if (a.wind === null) return mark
  return `${mark} ${opts.ascii ? windInput(a.wind) : formatWind(a.wind)}`
}

/** The result a series gives: the best mark (its wind too), the other marks for ties, or NM with no valid mark. */
export function seriesResult(attempts: (Attempt | null)[]): FieldResult | null {
  const taken = attempts.filter((a): a is Attempt => a !== null)
  if (taken.length === 0) return null
  const marked = taken.filter((a) => a.outcome === 'mark').sort((a, b) => b.mark! - a.mark!)
  if (marked.length === 0) return { status: 'nm', mark: null, wind: null, tiebreak: null }
  const [best, ...rest] = marked
  return { status: 'ok', mark: best!.mark, wind: best!.wind, tiebreak: rest.map((a) => a.mark!) }
}

const CELL = /^(o|xo|xxo|xxx|x|xx|-|x-|xx-|r|xr|xxr)$/

/** A bar-height cell as typed: "XO", "xxx", "-" (spaces and capitals allowed); empty for not jumped there. */
export function readCell(raw: string): Read<string | null> {
  const text = raw.replace(/\s+/g, '').toLowerCase().replace('–', '-')
  if (text === '') return { ok: true, value: null }
  return CELL.test(text) ? { ok: true, value: text } : { ok: false, message: 'Use o, xo, xxo, xxx, –, x– or r (x for a failure, o for a clearance, – for a pass, r for retired).' }
}

/** True when something was typed after the athlete retired; attempts or bars in order. */
export function afterRetired(taken: (string | null | undefined)[]): boolean {
  const at = taken.findIndex((t) => /r$/i.test(t ?? ''))
  return at >= 0 && taken.slice(at + 1).some(Boolean)
}

/** Failures in a row, carried across heights (passes don't break the run): 3 means the athlete is out. */
export function failuresInARow(cells: (string | null)[]): number {
  let run = 0
  for (const c of cells) for (const ch of c ?? '') run = ch === 'x' ? run + 1 : ch === 'o' ? 0 : run
  return run
}

/**
 * The result of a vertical event from its cells, lowest bar first: the highest bar cleared, and for ties the failures
 * at that bar, then all failures up to it (World Athletics countback). NM when nothing was cleared.
 */
export function heightResult(cells: { height: number; tries: string | null }[]): FieldResult | null {
  const jumped = cells.filter((c) => c.tries !== null).sort((a, b) => a.height - b.height)
  if (jumped.length === 0) return null
  const cleared = jumped.filter((c) => c.tries!.endsWith('o'))
  if (cleared.length === 0) return { status: 'nm', mark: null, wind: null, tiebreak: null }
  const best = cleared[cleared.length - 1]!
  const fails = (t: string) => [...t].filter((ch) => ch === 'x').length
  const total = jumped.filter((c) => c.height <= best.height).reduce((n, c) => n + fails(c.tries!), 0)
  return { status: 'ok', mark: best.height, wind: null, tiebreak: [fails(best.tries!), total] }
}

export type SavedAttempt = { attempt_no: number | null; height: number | null; outcome: string; mark: number | null; wind: number | null }

/**
 * The changed boxes (a1 to a10, or bars as h:150; empty takes one back) put into the attempts already saved, and the
 * result they give together. Boxes that are not named stay as saved, so a page that is behind cannot erase them.
 */
export function mergeAttempts(kind: 'distance' | 'height', saved: SavedAttempt[], values: Record<string, string>, windMeasured: boolean): Read<{ attempts: SavedAttempt[]; result: FieldResult | null }> {
  const at = new Map(saved.map((a) => [a.attempt_no ?? a.height!, a]))
  for (const [box, raw] of Object.entries(values)) {
    const [, letter, digits] = /^(a|h:)(\d{1,3})$/.exec(box) ?? []
    const n = Number(digits)
    if (!n || (letter === 'a') !== (kind === 'distance') || (letter === 'a' && n > MAX_ATTEMPTS)) return { ok: false, message: 'That box is not part of this event. Reload the page.' }
    if (kind === 'distance') {
      const read = readAttempt(String(raw), windMeasured)
      if (!read.ok) return read
      if (read.value) at.set(n, { attempt_no: n, height: null, ...read.value })
      else at.delete(n)
    } else {
      const read = readCell(String(raw))
      if (!read.ok) return read
      if (read.value) at.set(n, { attempt_no: null, height: n, outcome: read.value, mark: null, wind: null })
      else at.delete(n)
    }
  }
  const attempts = [...at].sort(([a], [b]) => a - b).map(([, a]) => a)
  const outcomes = attempts.map((a) => (kind === 'distance' && a.outcome === 'retired' ? 'r' : a.outcome))
  if (kind === 'height' && outcomes.some((_, i) => i > 0 && failuresInARow(outcomes.slice(0, i)) >= 3)) return { ok: false, message: 'Out after three failures in a row.' }
  if (afterRetired(outcomes)) return { ok: false, message: 'They retired (r) before this one. Change that r first.' }
  const result =
    kind === 'height'
      ? heightResult(attempts.map((a) => ({ height: a.height!, tries: a.outcome })))
      : seriesResult(attempts.map((a) => ({ outcome: a.outcome as Attempt['outcome'], mark: a.mark, wind: a.wind })))
  return { ok: true, value: { attempts, result } }
}

/** Bar heights as typed, "1.50 1.55 1.60" or one per line, in cm; they must go up. */
export function readHeights(raw: string): Read<number[]> {
  const parts = raw.split(/[\s,;]+/).filter(Boolean)
  if (parts.length === 0) return { ok: false, message: 'Enter at least one bar height, like 1.50.' }
  if (parts.length > 60) return { ok: false, message: 'Use at most 60 heights.' }
  const out: number[] = []
  for (const p of parts) {
    const m = parseMark(p, 'height')
    if (!m.ok) return { ok: false, message: `${p}: ${m.message}` }
    if (out.length && m.value <= out[out.length - 1]!) return { ok: false, message: 'Each height must be higher than the one before.' }
    out.push(m.value)
  }
  return { ok: true, value: out }
}

/** A series for result boards and print: "6.12 +0.5, X, –" or, for vertical events, "1.40 o, 1.45 xo, 1.50 xxx". */
export function seriesText(rows: { attempt_no: number | null; height: number | null; outcome: string; mark: number | null; wind: number | null }[]): string {
  const sorted = [...rows].sort((a, b) => (a.attempt_no ?? 0) - (b.attempt_no ?? 0) || (a.height ?? 0) - (b.height ?? 0))
  return sorted
    .map((r) =>
      r.height !== null
        ? `${(r.height / 100).toFixed(2)} ${r.outcome.replace('-', '–')}` // lowercase: a capital O reads as 0 in Barlow
        : attemptText({ outcome: r.outcome as Attempt['outcome'], mark: r.mark, wind: r.wind }),
    )
    .join(', ')
}
