'use client'

import { useActionState, useState } from 'react'
import { addEntries, addRelayTeam, allocateBibs, saveRelayTeam, setBib, updateEntryMark } from '@/app/(app)/competitions/entry-actions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { Field, FormMessage } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ATHLETE_SEX_LABEL, nameColor, RELAY_LEGS, TEAM_NAME_MAX, type AthleteSex } from '@/lib/athletes'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { cn } from '@/lib/utils'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

const SMALL_INPUT =
  'h-10 rounded-md border border-input bg-line px-2.5 text-[15px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive'

export type Candidate = { id: string; name: string; sex: AthleteSex; club: string | null }

/** Tick athletes from the registry to enter them in one event. The filter only hides rows; ticks are kept. */
export function AddEntriesForm({
  competitionId,
  eventId,
  candidates,
}: {
  competitionId: string
  eventId: string
  candidates: (Candidate & { countryCode: string | null; photo?: string })[]
}) {
  const [state, action, pending] = useActionState(addEntries, IDLE)
  const [filter, setFilter] = useState('')
  const term = filter.trim().toLocaleLowerCase('en')
  const shown = (c: Candidate) => !term || `${c.name} ${c.club ?? ''}`.toLocaleLowerCase('en').includes(term)
  const visible = candidates.filter(shown).length

  return (
    <form key={state.status === 'success' ? state.message : 'form'} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="competition_event_id" value={eventId} />
      <Message state={state} />
      {candidates.length > 8 && (
        <div className="grid gap-1.5 sm:max-w-sm">
          <label htmlFor="entry-filter" className="text-[15px] font-semibold text-night">
            Find by name or club
          </label>
          <Input id="entry-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} autoComplete="off" />
        </div>
      )}
      <fieldset aria-describedby={state.fieldErrors?.athlete ? 'athlete-error' : undefined} className="min-w-0">
        <legend className="sr-only">Athletes who can enter</legend>
        {state.fieldErrors?.athlete && (
          <p id="athlete-error" className="mb-2 text-sm font-medium text-destructive">
            {state.fieldErrors.athlete}
          </p>
        )}
        <ul className="grid max-h-[26rem] overflow-y-auto rounded-md border border-border sm:grid-cols-2">
          {candidates.map((c) => (
            <li key={c.id} className={shown(c) ? undefined : 'hidden'}>
              <label className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 hover:bg-ice/60 has-[:checked]:bg-ice">
                <input type="checkbox" name="athlete" value={c.id} className="size-[18px] shrink-0 accent-sprint-deep" />
                <Avatar src={c.photo} name={c.name} className="size-8 text-[13px]" />
                <Flag code={c.countryCode} className="shrink-0" />
                <span className="min-w-0">
                  <span className={cn('block truncate text-[15px] font-semibold', nameColor(c.sex))}>{c.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {ATHLETE_SEX_LABEL[c.sex]}
                    {c.club && `, ${c.club}`}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {visible === 0 && <p className="mt-2 text-[15px] text-muted-foreground">Nobody matches.</p>}
      </fieldset>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? 'Entering…' : 'Enter ticked athletes'}
      </Button>
    </form>
  )
}

/** Enters a relay team by name. Club names are offered as suggestions. */
export function AddRelayTeamForm({ competitionId, eventId, clubs }: { competitionId: string; eventId: string; clubs: string[] }) {
  const [state, action, pending] = useActionState(addRelayTeam, IDLE)
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="competition_event_id" value={eventId} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,22rem)_auto] sm:items-end">
        <Field
          name="team_name"
          label="Team name"
          hint="Usually the club or school, with A or B for a second team."
          maxLength={TEAM_NAME_MAX}
          list="team-clubs"
          autoComplete="off"
          defaultValue={state.status === 'error' ? state.values?.team_name : ''}
          error={state.fieldErrors?.team_name}
        />
        <Button type="submit" disabled={pending} className="sm:justify-self-start">
          {pending ? 'Entering…' : 'Enter team'}
        </Button>
      </div>
      <datalist id="team-clubs">
        {clubs.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </form>
  )
}

/** A relay team's runners: four legs in running order, then up to two reserves. */
export function RelayTeamEditor({
  id,
  competitionId,
  name,
  legs,
  candidates,
}: {
  id: string
  competitionId: string
  name: string
  legs: (string | null)[]
  candidates: Candidate[]
}) {
  const [state, action, pending] = useActionState(saveRelayTeam, IDLE)
  const value = (i: number) => state.values?.[`leg${i + 1}`] ?? legs[i] ?? ''
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="competition_id" value={competitionId} />
      <Message state={state} />
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {RELAY_LEGS.map((label, i) => (
          <div key={i} className="grid gap-1.5">
            <label htmlFor={`${id}-leg${i + 1}`} className="text-[15px] font-semibold text-night">
              {label}
            </label>
            <Select id={`${id}-leg${i + 1}`} name={`leg${i + 1}`} defaultValue={value(i)} aria-label={`${label} of ${name}`}>
              <option value="">Nobody yet</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id} className={nameColor(c.sex)}>
                  {c.club ? `${c.name} (${c.club})` : c.name}
                </option>
              ))}
            </Select>
          </div>
        ))}
      </div>
      <Button type="submit" size="sm" disabled={pending} className="justify-self-start">
        {pending ? 'Saving…' : 'Save runners'}
      </Button>
    </form>
  )
}

/** One entry's seed mark, saved on its own. */
export function EntryMarkEditor({ id, competitionId, mark, label }: { id: string; competitionId: string; mark: string; label: string }) {
  const [state, action, pending] = useActionState(updateEntryMark, IDLE)
  const value = state.values?.mark ?? mark
  const error = state.fieldErrors?.mark ?? (state.status === 'error' ? state.message : undefined)
  return (
    <form key={JSON.stringify(state)} action={action} className="flex w-52 flex-wrap items-center gap-2" noValidate>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="competition_id" value={competitionId} />
      <input
        name="mark"
        defaultValue={value}
        inputMode="decimal"
        placeholder="—"
        aria-label={`Entry mark for ${label}`}
        aria-invalid={error ? true : undefined}
        className={`${SMALL_INPUT} w-24`}
      />
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-10">
        {pending ? '…' : 'Save'}
      </Button>
      {state.status === 'success' && (
        <span role="status" className="text-sm font-medium text-sprint-deep">
          Saved
        </span>
      )}
      {error && (
        <span role="alert" className="basis-full text-sm font-medium text-destructive">
          {error}
        </span>
      )}
    </form>
  )
}

export function BibAllocationForm({
  competitionId,
  nextStart,
  ageGroups,
}: {
  competitionId: string
  nextStart: number
  ageGroups: { id: string; name: string }[]
}) {
  const [state, action, pending] = useActionState(allocateBibs, IDLE)
  const values = state.values ?? {}
  const errors = state.fieldErrors ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[9rem_14rem_14rem] lg:grid-cols-[9rem_14rem_14rem_auto] sm:items-end">
        <Field name="start" label="Start at" inputMode="numeric" defaultValue={values.start ?? String(nextStart)} error={errors.start} />
        <div className="grid gap-1.5">
          <label htmlFor="order" className="text-[15px] font-semibold text-night">
            In the order of
          </label>
          <Select id="order" name="order" defaultValue={values.order ?? 'club'}>
            <option value="club">Club, then last name</option>
            <option value="name">Last name</option>
          </Select>
        </div>
        {ageGroups.length > 0 && (
          <div className="grid gap-1.5">
            <label htmlFor="age_group" className="text-[15px] font-semibold text-night">
              Who
            </label>
            <Select id="age_group" name="age_group" defaultValue={values.age_group ?? ''}>
              <option value="">Everyone entered</option>
              {ageGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  Only {g.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Button type="submit" disabled={pending} className="sm:justify-self-start">
          {pending ? 'Numbering…' : 'Number athletes without a bib'}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Numbers already given stay as they are; taken numbers are skipped. For ranges, number one age group at a time with its own start, for example 100 for U17 and 200 for seniors.
      </p>
    </form>
  )
}

export function BibEditor({
  competitionId,
  athleteId,
  number,
  label,
}: {
  competitionId: string
  athleteId: string
  number: number | null
  label: string
}) {
  const [state, action, pending] = useActionState(setBib, IDLE)
  const value = state.values?.number ?? (number === null ? '' : String(number))
  const error = state.fieldErrors?.number ?? (state.status === 'error' ? state.message : undefined)
  return (
    <form key={JSON.stringify(state)} action={action} className="flex w-36 flex-wrap items-center gap-1.5" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="athlete_id" value={athleteId} />
      <input
        name="number"
        defaultValue={value}
        inputMode="numeric"
        placeholder="—"
        aria-label={`Bib number for ${label}`}
        aria-invalid={error ? true : undefined}
        className={`${SMALL_INPUT} w-20 text-center font-display text-[17px] font-bold`}
      />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} className="h-10 px-2.5">
        {pending ? '…' : 'Set'}
      </Button>
      {error && (
        <span role="alert" className="basis-full text-sm font-medium text-destructive">
          {error}
        </span>
      )}
    </form>
  )
}
