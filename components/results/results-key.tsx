import { CircleHelp } from 'lucide-react'
import { RECORD_KINDS } from '@/lib/records'
import { STATUS_MEANING, WIND_LIMIT, type ResultKind } from '@/lib/results'

/**
 * What the short letters on a results board mean, for fans and families seeing one for the first time. The board's
 * own tooltips only work with a mouse, so this is the explanation that also works on a phone. Closed by default.
 */
export function ResultsKey({ kind, wind, rounds }: { kind: ResultKind; wind: boolean; rounds: boolean }) {
  const field = kind === 'distance' || kind === 'height'
  const rows: [string, string][] = [
    ['Provisional', 'The result as it came in. It can still change until the officials check it.'],
    ['Official', 'Checked and approved by the officials. This is the final result.'],
    ...(rounds
      ? ([
          ['Q', 'Through to the next round because of their place in the heat.'],
          ['q', `Through to the next round as one of the fastest${field ? ' or best' : ''} of the rest.`],
        ] as [string, string][])
      : []),
    ['PB', 'Personal best: the best this athlete has ever done in this event.'],
    ['SB', 'Season best: the best this athlete has done this year.'],
    [
      'MR, NR…',
      `A new record, the best mark ever at that level: ${RECORD_KINDS.map((r) => `${r.kind} ${r.label.toLowerCase()}`).join(', ')}. With = in front (=MR) they equalled it.`,
    ],
    ...(field
      ? ([
          ['x', 'A foul: the attempt did not count.'],
          ['–', 'A pass: the athlete chose to skip this attempt.'],
          ['r', 'Retired: the athlete stopped here. Earlier attempts still count.'],
          ...(kind === 'height' ? ([['o', 'Cleared the bar.']] as [string, string][]) : []),
          ['NM', STATUS_MEANING.nm],
        ] as [string, string][])
      : ([['DNF', STATUS_MEANING.dnf]] as [string, string][])),
    ['DNS', STATUS_MEANING.dns],
    ['DQ', `${STATUS_MEANING.dq}: broke a rule, such as a false start or stepping out of the lane.`],
    ...(wind
      ? ([
          [
            'Wind',
            `Metres per second. A plus means the wind was pushing the athletes along. Above +${WIND_LIMIT.toFixed(1)} the mark still counts for the race but not for records.`,
          ],
        ] as [string, string][])
      : []),
  ]
  return (
    <details className="group rounded-md border border-border bg-line/40">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold text-night [&::-webkit-details-marker]:hidden">
        <CircleHelp aria-hidden="true" className="size-5 text-sprint-deep" strokeWidth={1.75} />
        What do the letters mean?
        <span aria-hidden="true" className="ml-auto text-muted-foreground transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <dl className="grid gap-x-6 border-t border-border px-4 py-3 sm:grid-cols-2">
        {rows.map(([term, meaning]) => (
          <div key={term} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b border-border/70 py-2 last:border-b-0">
            <dt className="font-display text-[17px] font-bold tabular-nums text-night">{term}</dt>
            <dd className="text-[15px] text-muted-foreground">{meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
