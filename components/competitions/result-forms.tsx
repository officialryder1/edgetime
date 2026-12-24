'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { saveHeatResults, withdrawApproval } from '@/app/(app)/competitions/result-actions'
import { Button } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { Field, FormMessage } from '@/components/ui/field'
import { Avatar } from '@/components/ui/avatar'
import { IDLE, keepTypedOnFailure } from '@/lib/auth/form-state'
import { MARK_EXAMPLE, STATUS_LABEL, STATUS_MEANING, type ResultKind, type ResultStatus } from '@/lib/results'
import { recordLabel } from '@/lib/records'
import { cn } from '@/lib/utils'
import { nameColor, type AthleteSex } from '@/lib/athletes'

// A dropped connection shows a message and keeps what was typed (lib/auth/form-state.ts).
const saveHeat = keepTypedOnFailure(saveHeatResults)

const INPUT =
  'h-10 rounded-md border border-input bg-line px-2.5 text-[16px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive disabled:bg-muted disabled:text-muted-foreground'

export type ResultRow = {
  entryId: string
  position: number
  bib: number | null
  name: string
  club: string
  countryCode: string | null
  photo?: string
  sex?: AthleteSex | null
  /** Bests before this round, formatted, and a new best set here. */
  pb: string | null
  sb: string | null
  best: 'PB' | 'SB' | null
  /** A record broken ("MR") or equalled ("=MR"). */
  record?: string | null
  scratched: boolean
  /** What is saved now, written so it parses back unchanged. */
  saved: { status: ResultStatus; mark: string; wind: string; note: string } | null
  place: number | null
  qualifier: 'Q' | 'q' | null
}

/** One heat's results: a mark or status per athlete, the heat wind where it is measured, and a reason once official. */
export function HeatResultsForm({
  competitionId,
  heatId,
  rows,
  kind,
  statuses,
  heatWind,
  athleteWind,
  official,
  placeWord,
  readOnly = false,
}: {
  competitionId: string
  heatId: string
  rows: ResultRow[]
  kind: ResultKind
  statuses: ResultStatus[]
  /** The heat's wind, or undefined when this event has no heat wind. */
  heatWind: string | undefined
  athleteWind: boolean
  official: boolean
  placeWord: string
  /** Viewers see the marks but cannot change them. */
  readOnly?: boolean
}) {
  const [state, action, pending] = useActionState(saveHeat, IDLE)
  // After an error the form keeps what was typed; after a save it shows what is stored.
  const typed = state.status === 'error' ? (state.values ?? {}) : {}
  const errors = state.fieldErrors ?? {}
  const initial = Object.fromEntries(rows.map((r) => [r.entryId, (typed[`status:${r.entryId}`] as ResultStatus) || r.saved?.status || 'ok']))
  const [status, setStatus] = useState<Record<string, string>>(initial)

  return (
    <form key={JSON.stringify(state)} action={action} className="mt-3 grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="heat_id" value={heatId} />
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      {state.status === 'success' && state.message && <FormMessage tone="success">{state.message}</FormMessage>}

      <fieldset disabled={readOnly} className="contents">
      {heatWind !== undefined && (
        <div className="w-36">
          <Field
            name="wind"
            id={`wind-${heatId}`}
            label="Wind (m/s)"
            inputMode="decimal"
            placeholder="+0.0"
            defaultValue={typed.wind ?? heatWind}
            error={errors.wind}
          />
        </div>
      )}

      <ol className="divide-y divide-border border-y border-border">
        {rows.map((r) => {
          const id = r.entryId
          const current = status[id] ?? 'ok'
          const markError = errors[`mark:${id}`]
          const windError = errors[`wind:${id}`]
          return (
            <li
              key={id}
              className={cn(
                'grid grid-cols-[2.75rem_minmax(0,1fr)_auto] gap-x-3 gap-y-2 py-3',
                athleteWind
                  ? 'xl:grid-cols-[2.75rem_3.25rem_minmax(0,1fr)_7.5rem_6rem_5.5rem_4.5rem] xl:items-center'
                  : 'xl:grid-cols-[2.75rem_3.25rem_minmax(0,1fr)_7.5rem_6rem_4.5rem] xl:items-center',
              )}
            >
              <input type="hidden" name="entry" value={id} />
              <span
                aria-label={`${placeWord} ${r.position}`}
                className="flex h-10 w-10 items-center justify-center rounded-sm bg-night font-display text-[20px] font-bold tabular-nums text-white"
              >
                {r.position}
              </span>
              <span className="hidden font-display text-[18px] font-bold tabular-nums text-night xl:block">
                {r.bib ?? <span className="text-muted-foreground">—</span>}
              </span>
              <span className="min-w-0">
                <span className={cn('flex items-center gap-2 font-semibold', r.scratched ? 'text-muted-foreground' : 'text-night')}>
                  <Avatar src={r.photo} name={r.name} className="size-8 text-[13px]" />
                  <Flag code={r.countryCode} />
                  <span className={cn('truncate', nameColor(r.sex))}>{r.name}</span>
                  {r.pb && <span className="shrink-0 text-[13px] font-medium tabular-nums text-muted-foreground">PB {r.pb}</span>}
                  {r.sb && <span className="shrink-0 text-[13px] font-medium tabular-nums text-muted-foreground">SB {r.sb}</span>}
                  {r.best && (
                    <abbr title={r.best === 'PB' ? 'New personal best' : 'New season best'} className="text-[13px] font-bold text-sprint-deep no-underline">
                      {r.best}
                    </abbr>
                  )}
                  {r.record && (
                    <abbr title={recordLabel(r.record)} className="text-[13px] font-extrabold text-night no-underline">
                      {r.record}
                    </abbr>
                  )}
                </span>
                <span className="block truncate text-[15px] text-muted-foreground">
                  <span className="xl:hidden">{r.bib ? `Bib ${r.bib}, ` : ''}</span>
                  {r.club}
                  {r.scratched && <span className="ml-2 font-semibold text-destructive">Scratched</span>}
                </span>
              </span>

              <PlaceBadge place={r.place} qualifier={r.qualifier} official={official} className="xl:order-1" />

              <div className="col-span-3 grid grid-cols-[minmax(0,1fr)_6rem] gap-2 xl:contents">
                <input
                  name={`mark:${id}`}
                  defaultValue={typed[`mark:${id}`] ?? r.saved?.mark ?? ''}
                  disabled={current !== 'ok'}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={MARK_EXAMPLE[kind].split(' or ')[0]}
                  aria-label={`Result for ${r.name}`}
                  aria-invalid={markError ? true : undefined}
                  className={cn(INPUT, 'w-full text-right font-display text-[18px] font-semibold')}
                />
                <select
                  name={`status:${id}`}
                  value={current}
                  onChange={(e) => setStatus((s) => ({ ...s, [id]: e.target.value }))}
                  aria-label={`Status for ${r.name}`}
                  className={cn(INPUT, 'w-full pr-1')}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s} title={s === 'ok' ? undefined : STATUS_MEANING[s]}>
                      {s === 'ok' ? (kind === 'time' ? 'Time' : kind === 'points' ? 'Points' : 'Mark') : STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
                {athleteWind && (
                  <input
                    name={`wind:${id}`}
                    defaultValue={typed[`wind:${id}`] ?? r.saved?.wind ?? ''}
                    disabled={current !== 'ok'}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="Wind"
                    aria-label={`Wind for ${r.name}, metres per second`}
                    aria-invalid={windError ? true : undefined}
                    className={cn(INPUT, 'col-span-2 w-full text-right xl:col-span-1')}
                  />
                )}
                <input type="hidden" name={`note:${id}`} value={typed[`note:${id}`] ?? r.saved?.note ?? ''} />
              </div>
              {(markError || windError) && (
                <p role="alert" className="col-span-3 text-sm font-medium text-destructive xl:order-2 xl:col-start-3 xl:col-end-[-1]">
                  {markError ?? windError}
                </p>
              )}
            </li>
          )
        })}
      </ol>

      </fieldset>

      {official && !readOnly && (
        <div className="max-w-xl">
          <Field
            name="reason"
            id={`reason-${heatId}`}
            label="Reason for the correction"
            hint="These results are official. Saving a change withdraws the approval until someone approves again."
            defaultValue={typed.reason ?? ''}
            error={errors.reason}
            maxLength={300}
          />
        </div>
      )}

      {!readOnly && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : official ? 'Save correction' : 'Save results'}
        </Button>
        <p className="text-sm text-muted-foreground">
          {kind === 'time' ? 'Times like 10.85 or 1:52.34.' : kind === 'points' ? 'Whole points.' : 'Metres, like 7.45.'} Leave a
          row empty until there is a result.
        </p>
      </div>}
    </form>
  )
}

/** The place, on the results board's night and amber once official. */
export function PlaceBadge({
  place,
  qualifier,
  official,
  className,
}: {
  place: number | null
  qualifier: 'Q' | 'q' | null
  official: boolean
  className?: string
}) {
  return (
    <span className={cn('flex items-center justify-end gap-1.5', className)}>
      {qualifier && (
        <span
          title={qualifier === 'Q' ? 'Through on place' : 'Through on time or mark'}
          className="font-display text-[17px] font-bold text-sprint-deep"
        >
          {qualifier}
        </span>
      )}
      {place !== null ? (
        <span
          aria-label={`Place ${place}`}
          className={cn(
            'flex h-10 min-w-10 items-center justify-center rounded-sm px-2 font-display text-[20px] font-bold tabular-nums',
            official ? 'bg-night text-amber' : 'border border-dashed border-night/30 text-night',
          )}
        >
          {place}
        </span>
      ) : (
        <span className="flex h-10 min-w-10 items-center justify-center text-muted-foreground" aria-hidden="true">
          –
        </span>
      )}
    </span>
  )
}

export function ApproveButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Approving…' : 'Approve results'}
    </Button>
  )
}

export function WithdrawApprovalForm({ competitionId, roundId, heatId }: { competitionId: string; roundId: string; heatId: string }) {
  const [state, action, pending] = useActionState(withdrawApproval, IDLE)
  return (
    <details className="mt-1">
      <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep">Withdraw the approval</summary>
      <form key={JSON.stringify(state)} action={action} className="mt-3 grid max-w-xl gap-3" noValidate>
        <input type="hidden" name="competition_id" value={competitionId} />
        <input type="hidden" name="round_id" value={roundId} />
        <input type="hidden" name="heat_id" value={heatId} />
        {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
        <Field
          name="reason"
          id={`withdraw-${heatId}`}
          label="Reason"
          hint="For example, a protest was upheld. The results go back to provisional."
          defaultValue={state.values?.reason ?? ''}
          error={state.fieldErrors?.reason}
          maxLength={300}
        />
        <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
          {pending ? 'Withdrawing…' : 'Withdraw approval'}
        </Button>
      </form>
    </details>
  )
}
