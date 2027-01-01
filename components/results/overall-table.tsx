import { Avatar } from '@/components/ui/avatar'
import { Flag } from '@/components/ui/flag'
import { nameColor } from '@/lib/athletes'
import { overallRows, standingsAfter, type CombinedRow } from '@/lib/combined'
import { ordinal } from '@/lib/format'
import { buildBoard } from '@/lib/results-board'
import { STATUS_LABEL, STATUS_MEANING, formatMark } from '@/lib/results'
import type { Round } from '@/lib/rounds'
import { cn } from '@/lib/utils'

/**
 * A decathlon or heptathlon added up: everyone by total points, and under each name every event with their mark and
 * the points it gave, then the total and place after it. The events wrap instead of scrolling sideways, so ten of them fit a phone.
 */
export function OverallTable({ rows, parts }: { rows: CombinedRow[]; parts: Round[] }) {
  const board = buildBoard(overallRows(rows), 'points', null, null)[0]
  if (!board) return <p className="max-w-[60ch] text-muted-foreground">Nobody is on a start list yet. The points add up here by themselves as the results of each event come in.</p>
  const resultOf = new Map(rows.map((r) => [`${r.entry_id}:${r.part}`, r]))
  const started = parts.filter((p) => rows.some((r) => r.part === p.part && r.status)).length
  const official = board.state === 'official'
  const after = standingsAfter(rows)
  const best = board.athletes.find((a) => a.place === 1)?.mark ?? 0
  return (
    <section aria-labelledby="overall" className="rounded-lg border border-border bg-line">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3 sm:px-5">
        <h3 id="overall" className="text-[22px] font-bold italic leading-tight text-night">
          {official ? 'Final points' : `Points after ${started} of ${parts.length} events`}
        </h3>
        <span className="text-[15px] font-medium text-muted-foreground">{official ? 'Official' : 'Can still change'}</span>
      </header>
      <ol className="divide-y divide-border">
        {board.athletes.map((a) => (
          <li key={a.entryId} className="px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <span className="w-7 shrink-0 font-display text-[22px] font-bold tabular-nums text-night">{a.place ?? <span className="text-muted-foreground">–</span>}</span>
              <Avatar name={a.name} className="size-9 text-[13px]" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="flex items-center gap-2 font-semibold">
                  <Flag code={a.countryCode} />
                  <span className={cn('min-w-0 break-words', nameColor(a.sex))}>{a.name}</span>
                </span>
                <span className="block text-[14px] text-muted-foreground">{[a.bib && `Bib ${a.bib}`, a.club].filter(Boolean).join(', ') || 'No club'}</span>
              </span>
              {a.status === 'ok' ? (
                <span className="text-right font-display text-[26px] font-bold leading-none tabular-nums text-night">
                  {a.mark}
                  <span className="mt-1 block font-sans text-[13px] font-medium text-muted-foreground">{a.place === 1 ? 'points' : `${best - a.mark!} behind`}</span>
                </span>
              ) : (
                a.status && (
                  <abbr title={STATUS_MEANING[a.status]} className="font-display text-[20px] font-semibold text-muted-foreground no-underline">
                    {STATUS_LABEL[a.status]}
                  </abbr>
                )
              )}
            </div>
            <dl className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-3 gap-y-2.5 sm:pl-10">
              {parts.map((p) => {
                const r = resultOf.get(`${a.entryId}:${p.part}`)
                const then = after.get(`${a.entryId}:${p.part}`)
                return (
                  <div key={p.id} className="border-l-2 border-border pl-2">
                    <dt className="text-[13px] leading-snug text-muted-foreground">{p.def.name}</dt>
                    <dd className="text-[15px] font-semibold tabular-nums leading-snug text-night">
                      {r?.status ? (r.status === 'ok' ? formatMark(r.mark!, p.def.result_type) : STATUS_LABEL[r.status]) : '–'}
                      {r?.points != null && <span className="block text-[14px] font-medium text-sprint-deep">{r.points} pts</span>}
                      {then && (
                        <span className="block text-[13px] font-normal text-muted-foreground">
                          Total {then.total}
                          {then.place && `, ${ordinal(then.place)}`}
                        </span>
                      )}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </li>
        ))}
      </ol>
    </section>
  )
}
