// The list of races beside the Results and Start lists tables: each event with its rounds and their heats.
import type { RaceEvent } from '@/components/competitions/race-list'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { ROUND_LABEL, compareKeys, roundOrder, type RoundKind } from '@/lib/events'
import { unitOf, type Round } from '@/lib/rounds'

type Heat = { id: string; event_round_id: string; number: number; starts_at: string | null }

/** "Heat 3", "Semifinal 1", "Final, heat 2". */
export function heatName(kind: RoundKind, unitWord: string, number: number): string {
  return kind === 'heat' || kind === 'quarterfinal' || kind === 'semifinal' ? `${ROUND_LABEL[kind].slice(0, -1)} ${number}` : `${ROUND_LABEL[kind]}, ${unitWord.toLowerCase()} ${number}`
}

/** Events in programme order, each with its rounds in running order, and the days they are on. */
export function raceEvents(rounds: Round[], heats: Heat[], finished: Set<string>, path: string, tz: string) {
  const events = new Map<string, RaceEvent & { order: number[] }>()
  for (const r of rounds) {
    const mine = heats.filter((x) => x.event_round_id === r.id)
    const word = unitOf(r) === 'heat' ? 'Heat' : 'Group'
    const item = (key: string, label: string, heat: Heat | undefined, done: boolean) => {
      const at = heat?.starts_at ?? r.startsAt
      return {
        key: `${r.id}:${key}`,
        href: `${path}?round=${r.id}${key ? `&heat=${key}` : ''}`,
        label,
        heatId: heat?.id ?? null,
        time: key === 'summary' || !at ? '' : formatCompetitionTime(at, tz),
        done,
        empty: mine.length === 0,
      }
    }
    const event = events.get(r.eventId) ?? { id: r.eventId, sex: r.sex, name: [r.def.name, r.facts.ages?.name].filter(Boolean).join(', '), rounds: [], order: r.order }
    event.rounds.push({
      id: r.id,
      day: r.startsAt ? formatCompetitionDay(r.startsAt, tz) : '',
      items:
        mine.length > 1
          ? [
              item('summary', `${ROUND_LABEL[r.kind]}, summary`, undefined, mine.every((x) => finished.has(x.id))),
              ...mine.map((x) => item(String(x.number), heatName(r.kind, word, x.number), x, finished.has(x.id))),
            ]
          : [item(mine[0] ? String(mine[0].number) : '', ROUND_LABEL[r.kind], mine[0], mine[0] ? finished.has(mine[0].id) : false)],
    })
    events.set(r.eventId, event)
  }
  const roundAt = new Map(rounds.map((r) => [r.id, roundOrder(r.kind)]))
  return {
    events: [...events.values()]
      .sort((a, b) => compareKeys(a.order, b.order))
      .map(({ id, sex, name, rounds: own }): RaceEvent => ({ id, sex, name, rounds: own.sort((a, b) => roundAt.get(a.id)! - roundAt.get(b.id)!) })),
    days: [...new Set(rounds.flatMap((r) => (r.startsAt ? [formatCompetitionDay(r.startsAt, tz)] : [])))].map((d) => ({ value: d, label: d })),
  }
}
