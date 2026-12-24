'use client'

// Field events attempt by attempt: one card per athlete with their attempt boxes (horizontal events) or bar-height
// cells (high jump, pole vault), saved one athlete at a time as officials work at the pit. Logic: lib/field.ts.
import { useActionState } from 'react'
import { saveBarHeights, saveFieldAttempts } from '@/app/(app)/competitions/result-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Avatar } from '@/components/ui/avatar'
import { IDLE, keepTypedOnFailure } from '@/lib/auth/form-state'
import { cn } from '@/lib/utils'
import { nameColor, type AthleteSex } from '@/lib/athletes'

// A dropped connection shows a message and keeps what was typed (lib/auth/form-state.ts).
const saveAttempts = keepTypedOnFailure(saveFieldAttempts)
const saveHeights = keepTypedOnFailure(saveBarHeights)

const BOX =
  'h-11 w-full rounded-md border border-input bg-line px-2 text-center text-[16px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive disabled:bg-muted disabled:text-muted-foreground'

export type AttemptBox = { name: string; label: string; value: string }

export type FieldAthlete = {
  entryId: string
  position: number
  name: string
  club: string
  countryCode: string | null
  photo?: string
  sex?: AthleteSex | null
  /** The result so far, formatted ("7.40", "NM"), and the place in the heat. */
  result: string | null
  place: number | null
  boxes: AttemptBox[]
  /** Horizontal events: in the best 8 after three rounds, so has attempts 4 to 6. */
  inFinal: boolean
  out: boolean
}

export function FieldAttempts({
  competitionId,
  heatId,
  athletes,
  vertical,
  windMeasured,
  official,
  readOnly,
}: {
  competitionId: string
  heatId: string
  athletes: FieldAthlete[]
  vertical: boolean
  windMeasured: boolean
  official: boolean
  readOnly: boolean
}) {
  return (
    <div className="mt-4 grid gap-3">
      <p className="max-w-[65ch] text-[15px] text-muted-foreground">
        {vertical
          ? 'Per bar: o cleared, xo or xxo cleared after failures, xxx out, – passed, x– failed then passed. Three failures in a row end the competition.'
          : `Each box: the mark${windMeasured ? ' and its wind (7.45 +1.2)' : ''}, X for a foul, – for a pass. After three rounds the best 8 take three more. The best attempt becomes the result.`}
      </p>
      {athletes.map((a) => (
        <AthleteAttempts
          key={a.entryId}
          competitionId={competitionId}
          heatId={heatId}
          athlete={a}
          vertical={vertical}
          official={official}
          readOnly={readOnly}
        />
      ))}
    </div>
  )
}

function AthleteAttempts({
  competitionId,
  heatId,
  athlete: a,
  vertical,
  official,
  readOnly,
}: {
  competitionId: string
  heatId: string
  athlete: FieldAthlete
  vertical: boolean
  official: boolean
  readOnly: boolean
}) {
  const [state, action, pending] = useActionState(saveAttempts, IDLE)
  const errors = state.fieldErrors ?? {}
  const values = state.values ?? {}
  const firstError = Object.entries(errors).find(([k]) => k !== 'reason')?.[1]
  const formId = `attempts-${a.entryId}`
  return (
    <form
      key={JSON.stringify(state)}
      action={action}
      aria-labelledby={`${formId}-name`}
      className={cn('rounded-md border border-border bg-white p-4', a.out && 'bg-line')}
      noValidate
    >
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="heat_id" value={heatId} />
      <input type="hidden" name="entry_id" value={a.entryId} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p id={`${formId}-name`} className="flex min-w-0 items-center gap-2 font-semibold text-night">
          <span className="font-display tabular-nums text-muted-foreground">{a.position}</span>
          <Avatar src={a.photo} name={a.name} className="size-8 text-[13px]" />
          <Flag code={a.countryCode} />
          <span className={cn('truncate', nameColor(a.sex))}>{a.name}</span>
          <span className="truncate text-[15px] font-normal text-muted-foreground">{a.club}</span>
        </p>
        <p className="font-display text-[20px] font-bold tabular-nums text-night">
          {a.place !== null && <span className="mr-2 text-[15px] font-semibold text-muted-foreground">{a.place}.</span>}
          {a.result ?? '—'}
          {a.out && <span className="ml-2 text-[14px] font-semibold text-muted-foreground">out</span>}
        </p>
      </div>
      <div className={cn('mt-3 grid gap-2', vertical ? 'grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))]' : 'grid-cols-3 sm:grid-cols-6')}>
        {a.boxes.map((b, i) => {
          const later = !vertical && i >= 3 && !a.inFinal && !b.value
          return (
            <label key={b.name} className="grid gap-1">
              <span className={cn('text-center text-[13px] font-semibold text-muted-foreground', later && 'opacity-60')}>{b.label}</span>
              <input
                name={b.name}
                defaultValue={values[b.name] ?? b.value}
                aria-label={`${vertical ? `Bar ${b.label}` : `Attempt ${b.label}`}, ${a.name}`}
                aria-invalid={errors[b.name] ? true : undefined}
                aria-describedby={errors[b.name] ? `${formId}-error` : undefined}
                disabled={readOnly}
                autoComplete="off"
                inputMode={vertical ? 'text' : 'decimal'}
                maxLength={vertical ? 4 : 12}
                className={cn(BOX, later && 'border-dashed')}
              />
            </label>
          )
        })}
      </div>
      {firstError && (
        <p id={`${formId}-error`} role="alert" className="mt-2 text-sm font-medium text-destructive">
          {firstError}
        </p>
      )}
      {!readOnly && (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          {official && (
            <div className="min-w-0 flex-1">
              <Field
                name="reason"
                id={`${formId}-reason`}
                label="Reason for the change"
                hint="This heat is official; saving a change withdraws the approval."
                defaultValue={values.reason}
                error={errors.reason}
                maxLength={300}
              />
            </div>
          )}
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? 'Saving…' : 'Save attempts'}
          </Button>
          {state.status === 'success' && state.message && (
            <span role="status" className="text-[15px] font-medium text-sprint-deep">
              {state.message}
            </span>
          )}
          {state.status === 'error' && state.message && !firstError && (
            <span role="alert" className="text-[15px] font-medium text-destructive">
              {state.message}
            </span>
          )}
        </div>
      )}
    </form>
  )
}

export function BarHeightsForm({ competitionId, heatId, heights }: { competitionId: string; heatId: string; heights: string }) {
  const [state, action, pending] = useActionState(saveHeights, IDLE)
  const values = state.values ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="mt-4 grid gap-3 rounded-md border border-border bg-line p-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="heat_id" value={heatId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Field
            name="heights"
            id={`heights-${heatId}`}
            label="Bar heights"
            hint="Lowest first, like 1.50 1.55 1.60. You can add higher bars as the competition goes on."
            defaultValue={values.heights ?? heights}
            error={state.fieldErrors?.heights}
            inputMode="decimal"
          />
        </div>
        <Button type="submit" variant="outline" disabled={pending} className="min-h-11">
          {pending ? 'Saving…' : 'Save heights'}
        </Button>
      </div>
      {state.status === 'success' && state.message && <FormMessage tone="success">{state.message}</FormMessage>}
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
    </form>
  )
}
