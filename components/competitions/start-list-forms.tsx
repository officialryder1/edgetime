'use client'

import { useActionState } from 'react'
import { seedFromResults, seedRound } from '@/app/(app)/competitions/start-list-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { cn } from '@/lib/utils'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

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
  shares = false,
  defaultPerLane = 1,
  submitLabel,
  from = 'entries',
  onDone,
}: {
  competitionId: string
  roundId: string
  usesLanes: boolean
  unit: Unit
  defaultHeats: number
  defaultLaneDraw: 'lot' | 'ranked'
  defaultLanes?: number
  /** The 800m: a lane may hold two athletes. */
  shares?: boolean
  defaultPerLane?: 1 | 2
  submitLabel: string
  /** Seed from entry marks (first round) or from the official results of the round before. */
  from?: 'entries' | 'results'
  /** In a pop-up: stacked, and told when the list is made. */
  onDone?: () => void
}) {
  const [state, action, pending] = useActionState(async (previous: FormState, form: FormData) => {
    const next = await (from === 'results' ? seedFromResults : seedRound)(previous, form)
    if (next.status === 'success') onDone?.()
    return next
  }, IDLE)
  const values = state.values ?? {}
  const errors = state.fieldErrors ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="round_id" value={roundId} />
      <Message state={state} />
      <div className={onDone ? 'grid grid-cols-2 items-end gap-4' : shares ? 'grid gap-4 sm:grid-cols-[6rem_6rem_9rem] xl:grid-cols-[6rem_6rem_9rem_minmax(0,16rem)_auto] sm:items-end' : usesLanes ? 'grid gap-4 sm:grid-cols-[7rem_7rem_minmax(0,16rem)_auto] sm:items-end' : 'grid gap-4 sm:grid-cols-[7rem_auto] sm:items-end'}>
        <Field name="heats" label={UNIT_PLURAL[unit]} inputMode="numeric" defaultValue={values.heats ?? String(defaultHeats)} error={errors.heats} />
        {usesLanes && (
          <>
            <Field name="lanes" label="Lanes" inputMode="numeric" defaultValue={values.lanes ?? String(defaultLanes)} error={errors.lanes} />
            {shares && (
              <div className={onDone ? 'col-span-2 grid gap-1.5' : 'grid gap-1.5'}>
                <label htmlFor="per_lane" className="text-[15px] font-semibold text-night">
                  In each lane
                </label>
                <Select id="per_lane" name="per_lane" defaultValue={values.perLane || String(defaultPerLane)}>
                  <option value="1">One athlete</option>
                  <option value="2">Up to two</option>
                </Select>
              </div>
            )}
            <div className={onDone ? 'col-span-2 grid gap-1.5' : cn('grid gap-1.5', shares && 'sm:max-xl:col-span-2')}>
              <label htmlFor="lane_draw" className="text-[15px] font-semibold text-night">
                Lane draw
              </label>
              <Select id="lane_draw" name="lane_draw" defaultValue={values.laneDraw ?? defaultLaneDraw}>
                <option value="ranked">By rank, best lanes first</option>
                <option value="lot">By lot</option>
              </Select>
            </div>
          </>
        )}
        <Button type="submit" disabled={pending} className={onDone ? 'col-span-2' : 'sm:justify-self-start'}>
          {pending ? 'Seeding…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
