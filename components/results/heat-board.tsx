import { Flag } from '@/components/ui/flag'
import { Avatar } from '@/components/ui/avatar'
import { eventAthleteSex, nameColor } from '@/lib/athletes'
import { formatCompetitionTime } from '@/lib/competitions'
import type { EventSex } from '@/lib/events'
import type { BoardAthlete, BoardHeat, HeatState, SummaryAthlete } from '@/lib/results-board'
import { STATUS_LABEL, STATUS_MEANING, formatMark, formatReaction, formatWind, type ResultKind } from '@/lib/results'
import { recordLabel } from '@/lib/records'
import { ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATE_LABEL: Record<Exclude<HeatState, 'start-list'>, string> = {
  provisional: 'Provisional',
  review: 'Under review',
  official: 'Official',
  corrected: 'Official, corrected',
}
const STATE_MEANING: Record<HeatState, string> = {
  'start-list': 'No results yet.',
  provisional: 'Results as they came in. They can still change until officials approve them.',
  review: 'These results were official and have been changed. They are waiting to be approved again.',
  official: 'Approved by the officials.',
  corrected: 'Changed after they were first approved, then approved again.',
}

type Props = {
  heat: BoardHeat
  unitWord: string
  placeWord: string
  kind: ResultKind
  road: boolean
  athleteWind: boolean
  timeZone: string
  /** Relays list teams, not athletes. */
  relay?: boolean
  /** Who the event is for: colours the names, or a relay team's runners. */
  sex: EventSex
  /** Field events: each athlete's series, as text ("6.12 +0.5, X, 6.00"), by entry. */
  series?: Map<string, string>
}

/**
 * One heat. Before results it is a plain start list; once results arrive it becomes the board: night, with the
 * marks in white while provisional and in amber, the timing colour, once official.
 */
export function HeatBoard(props: Props) {
  return props.heat.state === 'start-list' ? <StartList {...props} /> : <Board {...props} />
}

function athleteLine(a: BoardAthlete) {
  return a.club ?? 'Unattached'
}

/** PB and SB before this round, stacked, for start lists. An SB equal to the PB is not repeated. */
function BestMarks({ a, kind, road }: { a: BoardAthlete; kind: ResultKind; road: boolean }) {
  if (a.pb === null) return null
  const line = (label: string, mark: number) => (
    <span className="block whitespace-nowrap leading-tight">
      <abbr title={label === 'PB' ? 'Personal best' : 'Season best'} className="text-[13px] font-semibold text-muted-foreground no-underline">
        {label}
      </abbr>{' '}
      <span className="font-display text-[16px] font-semibold tabular-nums text-night">{formatMark(mark, kind, { road })}</span>
    </span>
  )
  return (
    <>
      {line('PB', a.pb)}
      {a.sb !== null && a.sb !== a.pb && line('SB', a.sb)}
    </>
  )
}

/** A new personal or season best, beside the mark that set it. */
function BestTag({ best, onDark }: { best: 'PB' | 'SB' | null; onDark?: boolean }) {
  if (!best) return null
  return (
    <abbr
      title={best === 'PB' ? 'New personal best' : 'New season best'}
      className={cn('block text-[13px] font-bold no-underline', onDark ? 'text-sprint' : 'text-sprint-deep')}
    >
      {best}
    </abbr>
  )
}

/** A record broken or equalled, beside the mark that set it. Amber, the timing colour, so it stands out. */
function RecordTag({ record, onDark }: { record?: string | null; onDark?: boolean }) {
  if (!record) return null
  return (
    <abbr title={recordLabel(record)} className={cn('block text-[13px] font-extrabold no-underline', onDark ? 'text-amber' : 'text-night')}>
      {record}
    </abbr>
  )
}

function StartList({ heat, unitWord, placeWord, relay, sex, kind, road, timeZone }: Props) {
  return (
    <section aria-label={`${unitWord} ${heat.number}, start list`} className="rounded-lg border border-border bg-line">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3 sm:px-5">
        <h3 className="text-[22px] font-bold italic leading-tight text-night">
          {unitWord} {heat.number}
          {heat.startsAt && <span className="ml-3 text-[17px] font-semibold not-italic tabular-nums">{formatCompetitionTime(heat.startsAt, timeZone)}</span>}
        </h3>
        <span className="text-[15px] font-medium text-muted-foreground">Start list</span>
      </header>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          {unitWord} {heat.number} start list
        </caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">{placeWord}</th>
            <th scope="col">Bib</th>
            <th scope="col">{relay ? 'Team' : 'Athlete'}</th>
            <th scope="col">Personal and season best</th>
          </tr>
        </thead>
        <tbody>
          {heat.athletes.map((a) => (
            <tr key={a.entryId} className="border-t border-border first:border-t-0">
              <td className="w-14 py-2.5 pl-4 sm:pl-5">
                <span className="grid size-9 place-items-center rounded-sm bg-night font-display text-[18px] font-bold tabular-nums text-line">
                  {a.position}
                </span>
              </td>
              <td className="w-14 py-2.5 font-display text-[17px] font-semibold tabular-nums text-muted-foreground">{a.bib ?? ''}</td>
              <td className="py-2.5 pr-4 sm:pr-5">
                <span className="flex items-center gap-2 font-semibold leading-tight text-night">
                  <Avatar name={a.name} className="size-8 text-[13px]" />
                  <Flag code={a.countryCode} />
                  <span className={cn(nameColor(a.sex), a.scratched && 'line-through')}>{a.name}</span>
                </span>
                <span className="block text-[15px] text-muted-foreground">
                  <span className={cn(relay && nameColor(eventAthleteSex(sex)))}>{athleteLine(a)}</span>
                  {a.scratched && <span className="ml-2 font-semibold text-destructive">Withdrawn</span>}
                </span>
              </td>
              <td className="py-2.5 pr-4 text-right align-top sm:pr-5">
                <BestMarks a={a} kind={kind} road={road} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Board({ heat, unitWord, placeWord, kind, road, athleteWind, timeZone, relay, sex, series }: Props) {
  const official = heat.state === 'official' || heat.state === 'corrected'
  const state = heat.state as Exclude<HeatState, 'start-list'>
  const markLabel = kind === 'time' ? 'Time' : kind === 'points' ? 'Points' : 'Mark'
  return (
    <section
      aria-label={`${unitWord} ${heat.number}, ${STATE_LABEL[state].toLowerCase()} results`}
      className="rounded-lg bg-night text-line [--men:#6cc4ff] [--women:#ff9ac6] shadow-[0_24px_50px_-32px_rgba(12,30,48,.8)]"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line/15 px-4 py-3 sm:px-5">
        <h3 className="text-[22px] font-bold italic leading-tight">
          {unitWord} {heat.number}
          {heat.wind !== null && <span className="ml-3 text-[15px] font-medium not-italic text-line/65">wind {formatWind(heat.wind)}</span>}
        </h3>
        <span
          title={STATE_MEANING[state]}
          className={cn(
            'rounded-sm px-2 py-0.5 text-[14px] font-bold',
            official ? 'bg-amber text-night' : state === 'review' ? 'border border-amber text-amber' : 'border border-dashed border-line/50 text-line/85',
          )}
        >
          {STATE_LABEL[state]}
        </span>
      </header>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          {unitWord} {heat.number} results, {STATE_LABEL[state].toLowerCase()}. {STATE_MEANING[state]}
        </caption>
        <thead>
          <tr className="text-[13px] text-line/55">
            <th scope="col" className="py-2 pl-4 pr-2 font-normal sm:pl-5">
              Place
            </th>
            <th scope="col" className="hidden py-2 pr-2 font-normal sm:table-cell">
              {placeWord}
            </th>
            <th scope="col" className="py-2 pr-2 font-normal">
              {relay ? 'Team' : 'Athlete'}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-normal sm:pr-5">
              {markLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {heat.athletes.map((a) => {
            const mark = a.status === 'ok' && a.mark !== null ? formatMark(a.mark, kind, { road }) : null
            return (
              <tr key={a.entryId} className={cn('border-t border-line/10', a.place === 1 && 'bg-line/[0.07]')}>
                <td className="w-12 py-2.5 pl-4 pr-2 align-top font-display text-[20px] font-bold tabular-nums sm:w-14 sm:pl-5">
                  {a.place ?? <span className="text-line/40">–</span>}
                </td>
                <td className="hidden w-12 py-2.5 pr-2 align-top font-display text-[18px] tabular-nums text-line/55 sm:table-cell">
                  {a.position}
                </td>
                <td className="py-2.5 pr-2">
                  <span className="flex items-center gap-2 font-semibold leading-tight">
                    <Avatar name={a.name} className="size-8 text-[13px]" />
                    <Flag code={a.countryCode} className="shadow-[0_0_0_1px_rgb(255_255_255/0.3)]" />
                    <span className={cn(nameColor(a.sex))}>{a.name}</span>
                  </span>
                  <span className="block text-[14px] text-line/60">
                    <span className="sm:hidden">
                      {placeWord} {a.position}
                      {a.bib ? `, bib ${a.bib}` : ''},{' '}
                    </span>
                    <span className="hidden sm:inline">{a.bib ? `Bib ${a.bib}, ` : ''}</span>
                    <span className={cn(relay && nameColor(eventAthleteSex(sex)))}>{athleteLine(a)}</span>
                  </span>
                  {series?.get(a.entryId) && (
                    <span className="mt-0.5 block font-display text-[15px] tabular-nums tracking-wide text-line/85">
                      <span className="sr-only">Attempts: </span>
                      {series.get(a.entryId)}
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-4 text-right align-top sm:pr-5">
                  <span className="inline-flex items-baseline gap-2">
                    {a.qualifier && (
                      <span
                        title={a.qualifier === 'Q' ? 'Through on place' : 'Through on time or mark'}
                        className="self-center rounded-sm border border-sprint/70 px-1.5 py-0.5 font-display text-[15px] font-bold leading-none text-sprint"
                      >
                        {a.qualifier}
                      </span>
                    )}
                    {mark ? (
                      <span className={cn('font-display text-[24px] font-bold leading-none tabular-nums', official ? 'text-amber' : 'text-line')}>
                        {mark}
                      </span>
                    ) : a.status ? (
                      <abbr
                        title={STATUS_MEANING[a.status as Exclude<typeof a.status, 'ok'>]}
                        className="font-display text-[18px] font-semibold no-underline text-line/70"
                      >
                        {STATUS_LABEL[a.status]}
                      </abbr>
                    ) : (
                      <span className="text-[14px] text-line/45">Waiting</span>
                    )}
                  </span>
                  <BestTag best={a.best} onDark />
                  <RecordTag record={a.record} onDark />
                  {athleteWind && a.wind !== null && <span className="block text-[13px] text-line/55">wind {formatWind(a.wind)}</span>}
                  {mark && a.reaction != null && <span className="block text-[13px] text-line/55">reaction {formatReaction(a.reaction)}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="border-t border-line/10 px-4 py-2.5 text-[14px] text-line/60 sm:px-5">
        {official && heat.officialAt
          ? `${heat.state === 'corrected' ? 'Corrected and approved' : 'Approved'} at ${formatCompetitionTime(heat.officialAt, timeZone)}.`
          : STATE_MEANING[state]}
      </p>
    </section>
  )
}

/**
 * Every heat of a round in one ranking. Light, so it reads as a summary beside the night heat boards; marks stay
 * night because only the official heat boards carry the amber.
 */
export function RoundSummary({
  title,
  placeWord,
  athletes,
  unitWord,
  kind,
  road,
  official,
  relay,
  sex,
}: {
  /** "Heats summary". */
  title: string
  /** "Lane" or "Order". */
  placeWord: string
  athletes: SummaryAthlete[]
  unitWord: string
  kind: ResultKind
  road: boolean
  official: boolean
  relay?: boolean
  sex: EventSex
}) {
  const unit = unitWord.toLowerCase()
  return (
    <section aria-labelledby="round-summary" className="rounded-lg border border-border bg-line">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3 sm:px-5">
        <h3 id="round-summary" className="text-[22px] font-bold italic leading-tight text-night">
          {title}
        </h3>
        <span className="text-[15px] font-medium text-muted-foreground">{official ? 'Official' : 'Can still change'}</span>
      </header>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          Every {unit} of the round in one ranking. {official ? 'All heats are official.' : 'Some results are not official yet.'}
        </caption>
        <thead>
          <tr className="text-[13px] text-muted-foreground">
            <th scope="col" className="py-2 pl-4 pr-2 font-normal sm:pl-5">
              Rank
            </th>
            <th scope="col" className="py-2 pr-2 font-normal">
              {relay ? 'Team' : 'Athlete'}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-normal sm:pr-5">
              {kind === 'time' ? 'Time' : kind === 'points' ? 'Points' : 'Mark'}
            </th>
          </tr>
        </thead>
        <tbody>
          {athletes.map((a) => {
            const wind = a.wind ?? a.heatWind
            const mark = a.status === 'ok' && a.mark !== null ? formatMark(a.mark, kind, { road }) : null
            return (
              <tr key={a.entryId} className="border-t border-border">
                <td className="w-12 py-2.5 pl-4 pr-2 align-top font-display text-[20px] font-bold tabular-nums text-night sm:w-14 sm:pl-5">
                  {a.rank ?? <span className="text-muted-foreground">–</span>}
                </td>
                <td className="py-2.5 pr-2">
                  <span className="flex items-center gap-2 font-semibold leading-tight text-night">
                    <Avatar name={a.name} className="size-8 text-[13px]" />
                    <Flag code={a.countryCode} />
                    <span className={cn(nameColor(a.sex))}>{a.name}</span>
                  </span>
                  <span className="block text-[14px] text-muted-foreground">
                    {a.bib ? `Bib ${a.bib}, ` : ''}
                    <span className={cn(relay && nameColor(eventAthleteSex(sex)))}>{athleteLine(a)}</span>
                  </span>
                  <span className="block text-[14px] text-muted-foreground">
                    {a.place !== null ? `${ordinal(a.place)} in ${unit} ${a.heat}` : `${unitWord} ${a.heat}`}, {placeWord.toLowerCase()} {a.position}
                  </span>
                  {a.sb !== null && (
                    <span className="block text-[14px] text-muted-foreground">
                      <abbr title="Season best before this round" className="no-underline">
                        SB
                      </abbr>{' '}
                      <span className="tabular-nums">{formatMark(a.sb, kind, { road })}</span>
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-4 text-right align-top sm:pr-5">
                  <span className="inline-flex items-baseline gap-2">
                    {a.qualifier && (
                      <span
                        title={a.qualifier === 'Q' ? 'Through on place' : 'Through on time or mark'}
                        className="self-center rounded-sm border border-sprint-deep/60 px-1.5 py-0.5 font-display text-[15px] font-bold leading-none text-sprint-deep"
                      >
                        {a.qualifier}
                      </span>
                    )}
                    {mark ? (
                      <span className="font-display text-[22px] font-bold leading-none tabular-nums text-night">{mark}</span>
                    ) : (
                      <abbr
                        title={STATUS_MEANING[a.status as Exclude<typeof a.status, 'ok'>]}
                        className="font-display text-[18px] font-semibold text-muted-foreground no-underline"
                      >
                        {STATUS_LABEL[a.status]}
                      </abbr>
                    )}
                  </span>
                  <BestTag best={a.best} />
                  <RecordTag record={a.record} />
                  {mark && wind !== null && <span className="block text-[13px] text-muted-foreground">wind {formatWind(wind)}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

