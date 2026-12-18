// Records a result is measured against (migration 20270105000000_competition_records). Pure, so it is unit-tested.
import { WIND_LIMIT, type ResultKind } from '@/lib/results'

/** Most important first: a result that breaks several is flagged with the first. */
export const RECORD_KINDS = [
  { kind: 'WR', label: 'World record' },
  { kind: 'AR', label: 'African record' },
  { kind: 'NR', label: 'National record' },
  { kind: 'CR', label: 'Championship record' },
  { kind: 'MR', label: 'Meet record' },
] as const

export type RecordKind = (typeof RECORD_KINDS)[number]['kind']
export type RecordMark = { kind: RecordKind; mark: number }

export function isRecordKind(v: string): v is RecordKind {
  return RECORD_KINDS.some((k) => k.kind === v)
}

export function recordLabel(flag: string): string {
  const equal = flag.startsWith('=')
  const label = RECORD_KINDS.find((k) => k.kind === flag.replace('=', ''))?.label ?? flag
  return equal ? `Equals the ${label.toLowerCase()}` : `New ${label.toLowerCase()}`
}

/**
 * The record a mark breaks ("MR") or equals ("=MR"), the most important first; null for none.
 * Wind-aided marks (more than +2.0 behind) never count, as in the rules.
 */
export function recordFlag(mark: number | null, kind: ResultKind, records: readonly RecordMark[], wind: number | null = null): string | null {
  if (mark === null || (wind ?? 0) > WIND_LIMIT) return null
  for (const { kind: k } of RECORD_KINDS) {
    const r = records.find((x) => x.kind === k)
    if (!r) continue
    const beats = kind === 'time' ? mark < r.mark : mark > r.mark
    if (beats) return k
    if (mark === r.mark) return `=${k}`
  }
  return null
}

/**
 * Flags for a whole round: only its best legal performance can set a record (equal marks share it), so a runner-up
 * who also beat the old mark is not flagged.
 * shortcut: rounds with several heats are treated as one race, so an earlier heat's record later bettered in the same
 * round is not flagged; track the order heats ran if officials ask for it.
 */
export function roundRecordFlags(
  results: readonly { entryId: string; mark: number | null; wind: number | null }[],
  kind: ResultKind,
  records: readonly RecordMark[],
): Map<string, string> {
  const flags = new Map<string, string>()
  if (records.length === 0) return flags
  const legal = results.filter((r) => r.mark !== null && (r.wind ?? 0) <= WIND_LIMIT)
  if (legal.length === 0) return flags
  const best = legal.reduce((b, r) => (kind === 'time' ? Math.min(b, r.mark!) : Math.max(b, r.mark!)), legal[0]!.mark!)
  for (const r of legal) {
    if (r.mark !== best) continue
    const flag = recordFlag(r.mark, kind, records, r.wind)
    if (flag) flags.set(r.entryId, flag)
  }
  return flags
}
