// The list of races beside the Results and Start lists tables: each event with its rounds and their heats.
import type { RaceEvent } from '@/components/competitions/race-list'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { compareKeys } from '@/lib/events'
import { unitOf, type Round } from '@/lib/rounds'

type Heat = { id: string; event_round_id: string; number: number; starts_at: string | null }

/** "Heat 3", "Semifinal 1", "Final, heat 2", "1. 100m, heat 2". */
export function heatName({ kind, name }: Pick<Round, 'kind' | 'name'>, unitWord: string, number: number): string {
  return kind === 'heat' || kind === 'quarterfinal' || kind === 'semifinal' ? `${name.slice(0, -1)} ${number}` : `${name}, ${unitWord.toLowerCase()} ${number}`
}

/** Events in programme order, each with its rounds in running order, and the days they are on. `summaries`: first a summary of each whole event. */
export function raceEvents(rounds: Round[], heats: Heat[], finished: Set<string>, path: string, tz: string, summaries = false) {
  const events = new Map<string, RaceEvent & { order: number[] }>()
  /** The overall points are final once every event they come from is. */
  const added = (eventId: string) =>
    rounds.filter((r) => r.eventId === eventId && r.part !== null).every((r) => {
      const own = heats.filter((h) => h.event_round_id === r.id)
      return own.length > 0 && own.every((h) => finished.has(h.id))
    })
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
        empty: mine.length === 0 && !r.overall,
      }
    }
    const event = events.get(r.eventId) ?? { id: r.eventId, sex: r.sex, name: [r.eventName, r.facts.ages?.name].filter(Boolean).join(', '), rounds: [], order: r.order }
    event.rounds.push({
      id: r.id,
      day: r.startsAt ? formatCompetitionDay(r.startsAt, tz) : '',
      items:
        mine.length > 1
          ? [
              item('summary', `${r.name}, summary`, undefined, mine.every((x) => finished.has(x.id))),
              ...mine.map((x) => item(String(x.number), heatName(r, word, x.number), x, finished.has(x.id))),
            ]
          : [item(mine[0] ? String(mine[0].number) : '', r.name, mine[0], r.overall ? added(r.eventId) : mine[0] ? finished.has(mine[0].id) : false)],
    })
    events.set(r.eventId, event)
  }
  const roundAt = new Map(rounds.map((r) => [r.id, r.order.at(-1)!]))
  return {
    events: [...events.values()]
      .sort((a, b) => compareKeys(a.order, b.order))
      .map(({ id, sex, name, rounds: own }): RaceEvent => {
        own.sort((a, b) => roundAt.get(a.id)! - roundAt.get(b.id)!)
        const first = rounds.find((r) => r.eventId === id)!
        const items = own.flatMap((r) => r.items)
        // The overall points of a decathlon are its summary already.
        const summary =
          summaries && !rounds.some((r) => r.eventId === id && r.part !== null)
            ? [{ id, day: own.at(-1)!.day, items: [{ key: `${id}:summary`, href: `${path}?event=${id}&view=summary`, label: `${first.eventName} summary`, heatId: null, time: '', done: items.every((i) => i.done), empty: items.every((i) => i.empty) }] }]
            : []
        return { id, sex, name, rounds: [...summary, ...own] }
      }),
    days: [...new Set(rounds.flatMap((r) => (r.startsAt ? [formatCompetitionDay(r.startsAt, tz)] : [])))].map((d) => ({ value: d, label: d })),
  }
}
