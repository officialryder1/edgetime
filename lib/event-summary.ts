import 'server-only'
import { seriesText } from '@/lib/field'
import { isRecordKind, type RecordMark } from '@/lib/records'
import { heatName } from '@/lib/race-events'
import { buildBoard, eventSummary, type BoardHeat, type SummaryAthlete } from '@/lib/results-board'
import type { ResultKind } from '@/lib/results'
import { roundBoardData } from '@/lib/public-cache'
import { unitOf, type Round } from '@/lib/rounds'

export type RoundData = Awaited<ReturnType<typeof roundBoardData>>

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

/** The rounds of one event in running order. None for a decathlon or heptathlon: its overall points are its summary. */
export function summaryRounds(rounds: Round[], eventId: unknown): Round[] {
  const own = rounds.filter((r) => r.eventId === eventId)
  return own.some((r) => r.part !== null) ? [] : own.sort((a, b) => a.order.at(-1)! - b.order.at(-1)!)
}

/** Everyone in the event in one ranking; `load` gives a round's data. Official once every heat of every round is. */
export async function loadEventSummary(own: Round[], load: (r: Round) => Promise<RoundData>): Promise<{ athletes: SummaryAthlete[]; official: boolean }> {
  const boards = await Promise.all(own.map(async (r) => ({ round: r, heats: roundBoard(r, await load(r)).heats })))
  const done = (h: BoardHeat) => h.state === 'official' || h.state === 'corrected'
  return {
    athletes: eventSummary(
      boards.map(({ round, heats }) => ({ heats, nameOf: (n: number) => (heats.length > 1 ? heatName(round, unitOf(round) === 'heat' ? 'Heat' : 'Group', n) : round.name) })),
      own[0]!.def.result_type as ResultKind,
    ),
    official: boards.every(({ heats }) => heats.length > 0 && heats.every(done)),
  }
}
