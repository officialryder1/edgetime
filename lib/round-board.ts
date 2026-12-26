import { seriesText } from '@/lib/field'
import { isRecordKind, type RecordMark } from '@/lib/records'
import { buildBoard } from '@/lib/results-board'
import type { ResultKind } from '@/lib/results'
import type { roundBoardData } from '@/lib/public-cache'
import type { Round } from '@/lib/rounds'

type RoundData = Awaited<ReturnType<typeof roundBoardData>>

/** Field events (not relays) also have attempts to load. */
export const isField = (r: Round) => (r.def.result_type === 'distance' || r.def.result_type === 'height') && r.def.category !== 'relay'

/** A round's heats as the public sees them, and each athlete's series of attempts. */
export function roundBoard(r: Round, { rows, bests, attempts, records }: RoundData) {
  const byEntry = new Map<string, NonNullable<typeof attempts>>()
  for (const a of attempts) byEntry.set(a.entry_id, [...(byEntry.get(a.entry_id) ?? []), a])
  const heats = buildBoard(rows, r.def.result_type as ResultKind, r.advanceByPlace, r.advanceByTime, {
    of: new Map(bests.map((b) => [b.entry_id, b])),
    wind: r.def.wind_measured ? (r.def.category === 'jump' ? 'athlete' : 'heat') : null,
    // A record of the decathlon is in points; it says nothing about its 100m.
    records: (r.part !== null ? [] : records).filter((x): x is RecordMark => isRecordKind(x.kind)),
  })
  return { heats, series: new Map([...byEntry].map(([id, list]) => [id, seriesText(list)])) }
}
