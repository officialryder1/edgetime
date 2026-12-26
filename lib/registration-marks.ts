// The marks an athlete gives when asking to enter, and an event's entry standard. Stored like results (lib/results.ts):
// milliseconds, centimetres or points. The database applies the standard the same way (private.meets_standard).
import { parseEntryMark } from '@/lib/athletes'
import { formatMark, parseMark, quickMark, type ResultKind } from '@/lib/results'

export type MarkBox = 'pb' | 'sb' | 'seed'
export type AskedMarks = { pb?: number; sb?: number; seed?: string }
export type MarkEvent = { result_type: ResultKind; road_race_profile: boolean }

export const MARK_LABEL: Record<MarkBox, string> = { pb: 'Personal best', sb: 'Season best', seed: 'Seed mark' }

/** What decides who gets in, chosen on Details. The database applies it the same way (private.event_full, private.meets_standard). */
export const LIMITS = [
  { value: 'entries', label: 'Number of entries' },
  { value: 'standard', label: 'Personal best (entry standard)' },
  { value: 'both', label: 'Both' },
]

/** An event's entry standard, or null when the meet only counts entries. */
export const usedStandard = (limitBy: string, standard: number | null) => (limitBy === 'entries' ? null : standard)

/** Which boxes one event shows. A standard needs a best to compare with, so it asks for one even when the meet does not. */
export function marksAsked(c: { ask_pb: boolean; ask_sb: boolean; ask_seed: boolean }, standard: number | null): MarkBox[] {
  return [...(c.ask_pb || (standard !== null && !c.ask_sb) ? ['pb' as const] : []), ...(c.ask_sb ? ['sb' as const] : []), ...(c.ask_seed ? ['seed' as const] : [])]
}

type Read = { ok: true; value: number | string | null } | { ok: false; message: string }

/** One typed mark; empty is fine, since not everyone has one yet. */
export function readMark(raw: string, box: MarkBox, event: MarkEvent): Read {
  const typed = quickMark(raw, event.result_type, event.road_race_profile)
  if (!typed) return { ok: true, value: null }
  const mark = parseMark(typed, event.result_type)
  if (!mark.ok || box !== 'seed') return mark
  const seed = parseEntryMark(typed)
  return seed === undefined ? { ok: false, message: 'Use at most two decimals.' } : { ok: true, value: seed }
}

/** What was typed for one event in the Register forms (boxes named "pb:<key>"); null when a box can't be read. */
export function readMarks(form: FormData, key: string, event: MarkEvent): AskedMarks | null {
  const marks: AskedMarks = {}
  for (const box of ['pb', 'sb', 'seed'] as const) {
    const raw = form.get(`${box}:${key}`)
    if (typeof raw !== 'string') continue
    const read = readMark(raw, box, event)
    if (!read.ok) return null
    if (read.value !== null) Object.assign(marks, { [box]: read.value })
  }
  return marks
}

const BETTER: Record<ResultKind, string> = { time: 'or faster', distance: 'or further', height: 'or higher', points: 'or more' }

export function standardText(standard: number, event: MarkEvent): string {
  return `${formatMark(standard, event.result_type, { road: event.road_race_profile })}${event.result_type === 'points' ? ' points' : ''} ${BETTER[event.result_type]}`
}

/** Whether the better of the two bests reaches the standard; `none` when neither was given. */
export function standardMet(standard: number | null, pb: number | null, sb: number | null, kind: ResultKind): 'met' | 'below' | 'none' {
  if (standard === null) return 'met'
  const bests = [pb, sb].filter((v) => v !== null)
  if (bests.length === 0) return 'none'
  return (kind === 'time' ? Math.min(...bests) <= standard : Math.max(...bests) >= standard) ? 'met' : 'below'
}
