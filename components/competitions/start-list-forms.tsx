'use client'

import { useActionState } from 'react'
import { addToStartList, moveAthlete, seedFromResults, seedRound } from '@/app/(app)/competitions/start-list-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { nameColor, type AthleteSex } from '@/lib/athletes'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

const SMALL_INPUT =
  'h-10 rounded-md border border-input bg-line px-2.5 text-[15px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive'

export type Unit = 'heat' | 'group'
const UNIT_PLURAL: Record<Unit, string> = { heat: 'Heats', group: 'Groups' }

export function SeedForm({
  competitionId,
  roundId,
  usesLanes,
  unit,
  defaultHeats,
  defaultLaneDraw,
  defaultLanes = 8,
  submitLabel,
  from = 'entries',
}: {
  competitionId: string
  roundId: string
  usesLanes: boolean
  unit: Unit
  defaultHeats: number
  defaultLaneDraw: 'lot' | 'ranked'
  defaultLanes?: number
  submitLabel: string
  /** Seed from entry marks (first round) or from the official results of the round before. */
  from?: 'entries' | 'results'
}) {
  const [state, action, pending] = useActionState(from === 'results' ? seedFromResults : seedRound, IDLE)
  const values = state.values ?? {}
  const errors = state.fieldErrors ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="round_id" value={roundId} />
      <Message state={state} />
      <div className={usesLanes ? 'grid gap-4 sm:grid-cols-[7rem_7rem_minmax(0,16rem)_auto] sm:items-end' : 'grid gap-4 sm:grid-cols-[7rem_auto] sm:items-end'}>
        <Field name="heats" label={UNIT_PLURAL[unit]} inputMode="numeric" defaultValue={values.heats ?? String(defaultHeats)} error={errors.heats} />
        {usesLanes && (
          <>
            <Field name="lanes" label="Lanes" inputMode="numeric" defaultValue={values.lanes ?? String(defaultLanes)} error={errors.lanes} />
            <div className="grid gap-1.5">
              <label htmlFor="lane_draw" className="text-[15px] font-semibold text-night">
                Lane draw
              </label>
              <Select id="lane_draw" name="lane_draw" defaultValue={values.laneDraw ?? defaultLaneDraw}>
                <option value="ranked">Best in lanes 3–6</option>
                <option value="lot">By lot</option>
              </Select>
            </div>
          </>
        )}
        <Button type="submit" disabled={pending} className="sm:justify-self-start">
          {pending ? 'Seeding…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

/** Moves one athlete; a taken place swaps the two. */
export function MoveForm({
  competitionId,
  id,
  heats,
  heatId,
  position,
  usesLanes,
  unit,
  label,
}: {
  competitionId: string
  id: string
  heats: { id: string; number: number }[]
  heatId: string
  position: number
  usesLanes: boolean
  unit: Unit
  label: string
}) {
  const [state, action, pending] = useActionState(moveAthlete, IDLE)
  const heat = state.status === 'error' ? (state.values?.heat ?? heatId) : heatId
  const place = state.status === 'error' ? (state.values?.position ?? String(position)) : String(position)
  const error = state.fieldErrors?.position ?? (state.status === 'error' ? state.message : undefined)
  const placeWord = usesLanes ? 'Lane' : 'Order'
  return (
    <form key={JSON.stringify(state) + heatId + position} action={action} className="flex w-[12.5rem] flex-wrap items-center gap-1.5" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="id" value={id} />
      {heats.length > 1 ? (
        <select
          name="heat_id"
          defaultValue={heat}
          aria-label={`${unit === 'heat' ? 'Heat' : 'Group'} for ${label}`}
          className={`${SMALL_INPUT} w-[4.5rem] pr-1`}
        >
          {heats.map((h) => (
            <option key={h.id} value={h.id}>
              {unit === 'heat' ? 'H' : 'G'}
              {h.number}
            </option>
          ))}
        </select>
      ) : (
        <input type="hidden" name="heat_id" value={heatId} />
      )}
      <input
        name="position"
        defaultValue={place}
        inputMode="numeric"
        aria-label={`${placeWord} for ${label}`}
        aria-invalid={error ? true : undefined}
        className={`${SMALL_INPUT} w-14 text-center`}
      />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} className="h-10 px-2.5">
        {pending ? '…' : 'Move'}
      </Button>
      {error && (
        <span role="alert" className="basis-full text-sm font-medium text-destructive">
          {error}
        </span>
      )}
    </form>
  )
}

export function AddToStartListForm({
  competitionId,
  roundId,
  candidates,
  heats,
  unit,
}: {
  competitionId: string
  roundId: string
  candidates: { id: string; label: string; sex: AthleteSex | null }[]
  heats: { id: string; number: number }[]
  unit: Unit
}) {
  const [state, action, pending] = useActionState(addToStartList, IDLE)
  const values = state.status === 'error' ? (state.values ?? {}) : {}
  const errors = state.fieldErrors ?? {}
  const unitWord = unit === 'heat' ? 'Heat' : 'Group'
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="round_id" value={roundId} />
      <input type="hidden" name="unit" value={unit} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor="add-entry" className="text-[15px] font-semibold text-night">
            Athlete
          </label>
          <Select id="add-entry" name="entry_id" defaultValue={values.entry ?? ''} aria-invalid={errors.entry ? true : undefined}>
            <option value="">Choose…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id} className={nameColor(c.sex)}>
                {c.label}
              </option>
            ))}
          </Select>
          {errors.entry && <p className="text-sm font-medium text-destructive">{errors.entry}</p>}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="add-heat" className="text-[15px] font-semibold text-night">
            {unitWord}
          </label>
          <Select id="add-heat" name="heat_id" defaultValue={values.heat ?? heats[0]?.id ?? ''} aria-invalid={errors.heat ? true : undefined}>
            {heats.map((h) => (
              <option key={h.id} value={h.id}>
                {unitWord} {h.number}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" disabled={pending} className="sm:justify-self-start">
          {pending ? 'Adding…' : 'Add to start list'}
        </Button>
      </div>
      {errors.heat && <p className="text-sm font-medium text-destructive">{errors.heat}</p>}
    </form>
  )
}
