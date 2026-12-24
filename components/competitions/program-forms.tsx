'use client'

import { useActionState, useState } from 'react'
import { addAgeGroup, addEvents, addRound, updateRound } from '@/app/(app)/competitions/program-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { GenderText } from '@/components/ui/gender-text'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import {
  AGE_GROUP_NAME_MAX,
  AGE_GROUP_PRESETS,
  CATEGORY_LABEL,
  type EventCategory,
  ONE_SEX,
  ROUNDS,
  SEX_LABEL,
  SEXES,
} from '@/lib/events'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {text}
    </p>
  ) : null
}

// ---------------------------------------------------------------- age groups

export function AgeGroupForm({ competitionId, taken }: { competitionId: string; taken: string[] }) {
  const [state, action, pending] = useActionState(addAgeGroup, IDLE)
  const values = state.status === 'error' ? (state.values ?? {}) : {}
  const [preset, setPreset] = useState(values.preset ?? '')
  const errors = state.fieldErrors ?? {}
  const options = AGE_GROUP_PRESETS.filter((p) => !taken.includes(p.name))

  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[14rem_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor="preset" className="text-[15px] font-semibold text-night">
            Add an age group
          </label>
          <Select
            id="preset"
            name="preset"
            defaultValue={values.preset ?? ''}
            onChange={(e) => setPreset(e.target.value)}
            aria-invalid={errors.preset ? true : undefined}
            aria-describedby={errors.preset ? 'preset-error' : undefined}
          >
            <option value="" disabled>
              Choose
            </option>
            {options.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
            <option value="custom">Something else…</option>
          </Select>
        </div>
        {preset !== 'custom' && (
          <Button type="submit" variant="outline" disabled={pending || !preset} className="sm:justify-self-start">
            {pending ? 'Adding…' : 'Add'}
          </Button>
        )}
      </div>
      <FieldError id="preset-error" text={errors.preset} />

      {preset === 'custom' && (
        <div className="grid gap-4 rounded-md border border-border p-4 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_auto] sm:items-end">
          <Field name="name" label="Name" maxLength={AGE_GROUP_NAME_MAX} defaultValue={values.name} error={errors.name} />
          <Field name="minAge" label="Youngest" inputMode="numeric" defaultValue={values.minAge} error={errors.minAge} />
          <Field name="maxAge" label="Oldest" inputMode="numeric" defaultValue={values.maxAge} error={errors.maxAge} />
          <Button type="submit" variant="outline" disabled={pending}>
            {pending ? 'Adding…' : 'Add'}
          </Button>
          <p className="text-sm text-muted-foreground sm:col-span-4">
            Ages count on the day set under Age groups in the competition’s details (31 December unless you changed it). Leave either end empty for no limit.
          </p>
        </div>
      )}
    </form>
  )
}

// ---------------------------------------------------------------- event picker

export type CatalogueEvent = { code: string; name: string; category: EventCategory }

export function AddEventsForm({
  competitionId,
  catalogue,
  ageGroups,
}: {
  competitionId: string
  catalogue: CatalogueEvent[]
  ageGroups: { id: string; name: string }[]
}) {
  const [state, action, pending] = useActionState(addEvents, IDLE)
  const errors = state.fieldErrors ?? {}
  const groups = new Map<EventCategory, CatalogueEvent[]>()
  for (const e of catalogue) groups.set(e.category, [...(groups.get(e.category) ?? []), e])

  return (
    // Remount after a success so the ticks clear; after an error the browser keeps them.
    <form key={state.status === 'success' ? state.message : 'form'} action={action} className="grid gap-8" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <Message state={state} />

      <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <fieldset aria-describedby={errors.sex ? 'sex-error' : undefined} className="min-w-0">
          <legend className="text-[15px] font-semibold text-night">For</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SEXES.map((s) => (
              <label
                key={s.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border px-3.5 py-2.5 transition-colors hover:bg-ice/60 has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
              >
                <input type="checkbox" name="sex" value={s.value} className="size-[18px] accent-sprint-deep" />
                <span className="font-medium text-night"><GenderText>{s.label}</GenderText></span>
              </label>
            ))}
          </div>
          <FieldError id="sex-error" text={errors.sex} />
        </fieldset>
        <div className="grid content-start gap-1.5">
          <label htmlFor="age_group_id" className="text-[15px] font-semibold text-night">
            Age group
          </label>
          <Select
            id="age_group_id"
            name="age_group_id"
            defaultValue=""
            required
            aria-invalid={errors.age_group_id ? true : undefined}
            aria-describedby={errors.age_group_id ? 'age-group-error' : undefined}
          >
            <option value="" disabled>
              Choose
            </option>
            {ageGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          {ageGroups.length === 0 && <p className="text-sm text-muted-foreground">Add an age group above first, such as Senior.</p>}
          <FieldError id="age-group-error" text={errors.age_group_id} />
        </div>
      </div>

      <fieldset aria-describedby={errors.event ? 'event-error' : undefined} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">Events</legend>
        <FieldError id="event-error" text={errors.event} />
        <div className="mt-3 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {[...groups].map(([category, events]) => (
            <div key={category} role="group" aria-labelledby={`cat-${category}`}>
              <h4 id={`cat-${category}`} className="border-b border-border pb-1.5 text-[15px] font-bold italic text-night">
                {CATEGORY_LABEL[category]}
              </h4>
              <ul className="mt-1">
                {events.map((e) => (
                  <li key={e.code}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-sm py-1.5 pl-1 pr-2 hover:bg-ice/60">
                      <input type="checkbox" name="event" value={e.code} className="size-[18px] shrink-0 accent-sprint-deep" />
                      <span className="text-[15px] text-night">
                        {e.name}
                        {ONE_SEX[e.code] && <GenderText>{` (${SEX_LABEL[ONE_SEX[e.code]!].toLowerCase()} only)`}</GenderText>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 border-t border-border pt-6">
        <p className="max-w-[60ch] text-[15px] text-muted-foreground">
          Each event is added once for every choice under For, and starts with a final. Add heats or semifinals on the
          schedule.
        </p>
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
          {pending ? 'Adding…' : 'Add ticked events'}
        </Button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------- rounds

export function AddRoundForm({
  competitionId,
  events,
}: {
  competitionId: string
  events: { id: string; label: string }[]
}) {
  const [state, action, pending] = useActionState(addRound, IDLE)
  const values = state.status === 'error' ? (state.values ?? {}) : {}
  const errors = state.fieldErrors ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-3" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor="competition_event_id" className="text-[15px] font-semibold text-night">
            Event
          </label>
          <Select
            id="competition_event_id"
            name="competition_event_id"
            defaultValue={values.competition_event_id ?? ''}
            aria-invalid={errors.competition_event_id ? true : undefined}
          >
            <option value="" disabled>
              Choose an event
            </option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="kind" className="text-[15px] font-semibold text-night">
            Round
          </label>
          <Select id="kind" name="kind" defaultValue={values.kind ?? 'heat'}>
            {ROUNDS.filter((r) => r.value !== 'final').map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? 'Adding…' : 'Add round'}
        </Button>
      </div>
      <FieldError id="event-choice-error" text={errors.competition_event_id} />
    </form>
  )
}

/** One round's time and Q / q rule, saved on its own so the schedule can be filled in row by row. */
export function RoundEditor({
  id,
  date,
  time,
  place,
  byTime,
  advances,
  label,
}: {
  id: string
  date: string
  time: string
  place: number | null
  byTime: number | null
  advances: boolean
  label: string
}) {
  const [state, action, pending] = useActionState(updateRound, IDLE)
  const values = state.values ?? { date, time, place: place?.toString() ?? '', byTime: byTime?.toString() ?? '' }
  const errors = state.fieldErrors ?? {}
  const base = `round-${id}`
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-2" noValidate aria-label={`Time and rule for ${label}`}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-2">
        <input
          type="date"
          name="date"
          aria-label={`${label}: day`}
          defaultValue={values.date}
          aria-invalid={errors.date ? true : undefined}
          className="h-10 w-[10.5rem] rounded-md border border-input bg-line px-2.5 text-[15px] text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <input
          type="time"
          name="time"
          aria-label={`${label}: time`}
          defaultValue={values.time}
          aria-invalid={errors.date ? true : undefined}
          className="h-10 w-[8.5rem] rounded-md border border-input bg-line px-2.5 text-[15px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        {advances && (
          <>
            <label className="flex items-center gap-1.5 text-[15px] font-semibold text-night">
              Q
              <input
                name="place"
                inputMode="numeric"
                aria-label={`${label}: qualify by place per heat`}
                defaultValue={values.place}
                aria-invalid={errors.place ? true : undefined}
                className="h-10 w-14 rounded-md border border-input bg-line px-2 text-center text-[15px] tabular-nums focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[15px] font-semibold text-night">
              q
              <input
                name="byTime"
                inputMode="numeric"
                aria-label={`${label}: fastest others who qualify`}
                defaultValue={values.byTime}
                aria-invalid={errors.byTime ? true : undefined}
                className="h-10 w-14 rounded-md border border-input bg-line px-2 text-center text-[15px] tabular-nums focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </label>
          </>
        )}
        <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-10">
          {pending ? 'Saving…' : 'Save'}
        </Button>
        {state.status === 'success' && (
          <span role="status" className="text-[15px] font-medium text-sprint-deep">
            Saved
          </span>
        )}
      </div>
      {(errors.date || errors.place || errors.byTime || (state.status === 'error' && state.message)) && (
        <p id={`${base}-error`} role="alert" className="text-sm font-medium text-destructive">
          {errors.date ?? errors.place ?? errors.byTime ?? state.message}
        </p>
      )}
    </form>
  )
}
