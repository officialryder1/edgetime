'use client'

import { Check, ChevronDown, LoaderCircle, UserPlus } from 'lucide-react'
import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import { addEntries, addRelayTeam, allocateBibs, createClub, createEntrant, saveRelayTeam, searchAthletes, updateEntryMark } from '@/app/(app)/competitions/entry-actions'
import { saveBib } from '@/app/(app)/competitions/start-list-actions'
import { ClubPicker } from '@/components/athlete/club-picker'
import { useBoxes } from '@/components/competitions/use-boxes'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { Field, FormMessage } from '@/components/ui/field'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Ask, Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { ATHLETE_SEX_LABEL, BIB_MAX, CLUB_SHORT_MAX, NAME_MAX, nameColor, RELAY_LEGS, TEAM_NAME_MAX, type AthleteSex } from '@/lib/athletes'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import type { PickerAthlete, PickerGroup } from '@/lib/entry-picker'
import { CLUB_NAME_MAX } from '@/lib/clubs'
import { CITY_MAX } from '@/lib/competitions'
import { cn } from '@/lib/utils'

function Message({ state }: { state: FormState }) {
  if (state.status === 'error' && state.message) return <FormMessage tone="error">{state.message}</FormMessage>
  if (state.status === 'success' && state.message) return <FormMessage tone="success">{state.message}</FormMessage>
  return null
}

const SMALL_INPUT =
  'h-10 rounded-md border border-input bg-line px-2.5 text-[15px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive'

export type Candidate = { id: string; name: string; sex: AthleteSex; club: string | null }

const GROUP_LABEL: Record<PickerGroup, string> = {
  event: 'Registered for this event',
  meet: 'Registered for this meet',
  others: 'Others on your athlete list',
  edgetime: 'Everyone else on EdgeTime',
}

/**
 * A dropdown with a search bar: athletes who can enter one event, those who registered first. The search also
 * brings in anyone else registered on EdgeTime (`searchAll`), and someone it does not find can be created. Ticks are kept while searching. The boxes sit outside the form, so React's reset after a refusal does not clear them.
 */
export function AddEntriesForm({ competitionId, eventId, candidates, searchAll, create }: { competitionId: string; eventId: string; candidates: PickerAthlete[]; searchAll: boolean; create: CreateOptions }) {
  const [filter, setFilter] = useState('')
  const [club, setClub] = useState('')
  const [country, setCountry] = useState('')
  const [open, setOpen] = useState(false)
  const [ticks, setTicks] = useState<string[]>([])
  // Everyone the searches brought in so far, so a tick survives the next search.
  const [found, setFound] = useState<PickerAthlete[]>([])
  const [finished, setFinished] = useState<{ asked: string; ok: boolean }>({ asked: '', ok: true })
  // The new athlete being created: what was typed, and the server's answer to it.
  const [creating, setCreating] = useState<FormState | null>(null)
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    if (form.has('firstName')) {
      const made = await createEntrant(prev, form)
      // Ticks stay: they are for other athletes.
      setCreating(made.status === 'success' ? null : made)
      if (made.status === 'success') setFilter('')
      return made.status === 'success' ? made : IDLE
    }
    const next = await addEntries(prev, form)
    if (next.status === 'success') {
      setFilter('')
      setOpen(false)
      setTicks([])
      setFound([])
      setFinished({ asked: '', ok: true })
    }
    return next
  }, IDLE)
  const search = useRef<HTMLInputElement>(null)
  const term = filter.trim()
  // A club is enough to look for; a country alone would be everyone.
  const asked = JSON.stringify([term, club, country])
  const searching = searchAll && (term.length >= 2 || club !== '') && finished.asked !== asked
  useEffect(() => {
    if (!searching) return
    let current = true
    const wait = setTimeout(async () => {
      const people = await searchAthletes(eventId, term, club, country).catch(() => null)
      if (!current) return
      if (people) setFound((old) => [...old, ...people.filter((p) => !old.some((o) => o.value === p.value))])
      setFinished({ asked, ok: people !== null })
    }, 300)
    return () => {
      current = false
      clearTimeout(wait)
    }
  }, [searching, asked, term, club, country, eventId])

  const everyone = [...candidates, ...found.filter((f) => !candidates.some((c) => c.value === f.value))]
  const ticked = everyone.filter((c) => ticks.includes(c.value))
  const words = term.toLocaleLowerCase('en').split(/\s+/)
  const shown = everyone.filter((c) => {
    const text = `${c.name} ${c.club ?? ''} ${c.clubName ?? ''}`.toLocaleLowerCase('en')
    const sameClub = !club || (c.clubName ?? c.club ?? '').trim().toLocaleLowerCase('en') === club.toLocaleLowerCase('en')
    return sameClub && (!country || c.countryCode === country) && words.every((w) => text.includes(w))
  })
  function startCreating() {
    // "ada grace obi": the last word is the last name.
    const at = term.lastIndexOf(' ')
    setCreating({ status: 'idle', values: { firstName: at < 0 ? term : term.slice(0, at), lastName: at < 0 ? '' : term.slice(at + 1), ...(club && { club }), ...(country && { countryCode: country }) } })
    setOpen(false)
  }
  const where = [club && `in ${club}`, country && `from ${create.countries.find((c) => c.code === country)?.name}`].filter(Boolean).join(' ')
  const groups = (['event', 'meet', 'others', 'edgetime'] as const).map((g) => ({ group: g, list: shown.filter((c) => c.group === g) })).filter((g) => g.list.length > 0)

  return (
    <div className="grid gap-4">
      <Message state={state} />
      <div
        className="grid gap-1.5"
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !open) return
          setOpen(false)
          search.current?.focus()
        }}
      >
        <label htmlFor="entry-filter" className="text-[15px] font-semibold text-night">
          Choose athletes
        </label>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_12rem_12rem]">
          <div className="relative col-span-2 lg:col-span-1">
            <Input
              ref={search}
              id="entry-filter"
              value={filter}
              placeholder="Search by name"
              autoComplete="off"
              className="pr-14"
              aria-expanded={open}
              aria-controls="entry-list"
              role="combobox"
              aria-autocomplete="list"
              aria-describedby={state.fieldErrors?.athlete ? 'athlete-error' : undefined}
              onClick={() => setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') setOpen(true)
              }}
              onChange={(e) => {
                setFilter(e.target.value)
                setOpen(true)
              }}
            />
            <button
              type="button"
              aria-label={open ? 'Close the list' : 'Open the list'}
              aria-expanded={open}
              aria-controls="entry-list"
              onClick={() => setOpen(!open)}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-md text-night focus-visible:outline-2 focus-visible:outline-sprint-deep"
            >
              <ChevronDown aria-hidden="true" className={cn('size-5', open && 'rotate-180')} />
            </button>
          </div>
          <Select
            aria-label="Club or school"
            value={club}
            onChange={(e) => {
              setClub(e.target.value)
              setOpen(true)
            }}
          >
            <option value="">All clubs</option>
            {create.clubs.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <div className="relative">
            <Select
              aria-label="Country"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value)
                setOpen(true)
              }}
              className={cn(country && 'pl-11')}
            >
              <option value="">All countries</option>
              {create.countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Flag code={country} className="pointer-events-none absolute left-3 top-1/2 h-4 -translate-y-1/2" />
          </div>
        </div>
        <div id="entry-list" role="group" aria-label="Athletes who can enter" hidden={!open} className="max-h-[26rem] overflow-y-auto rounded-md border border-border bg-line">
          {groups.map(({ group, list }) => (
            <section key={group} aria-label={GROUP_LABEL[group]}>
              <h4 className="sticky top-0 z-10 border-b border-border bg-ice px-3 py-2 text-[15px] font-semibold not-italic text-night">
                {GROUP_LABEL[group]} <span className="tabular-nums text-muted-foreground">({list.length})</span>
              </h4>
              <ul className="grid sm:grid-cols-2">
                {list.map((c) => (
                  <li key={c.value} className="min-w-0">
                    <label className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 hover:bg-ice/60 has-[:checked]:bg-ice">
                      <input
                        type="checkbox"
                        checked={ticks.includes(c.value)}
                        onChange={(e) => setTicks(e.target.checked ? [...ticks, c.value] : ticks.filter((t) => t !== c.value))}
                        className="size-[18px] shrink-0 accent-sprint-deep"
                      />
                      <Avatar src={c.photo} name={c.name} className="size-8 text-[13px]" />
                      <Flag code={c.countryCode} className="shrink-0" />
                      <span className="min-w-0">
                        <span className={cn('block truncate text-[15px] font-semibold', nameColor(c.sex))}>{c.name}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          <GenderText>{ATHLETE_SEX_LABEL[c.sex]}</GenderText>
                          {c.born && `, born ${c.born}`}
                          {c.club && `, ${c.club}`}
                        </span>
                        {c.addedBy && <AddedBy name={c.addedBy} />}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p role="status" className="px-3 py-3 text-[15px] text-muted-foreground empty:hidden">
            {searching
              ? 'Searching everyone on EdgeTime…'
              : !finished.ok && finished.asked === asked
                ? 'The search did not work. Check your connection and search again.'
                : (term || where) && groups.length === 0 && (term.length >= 2 || club || !searchAll)
                  ? `Nobody ${[where, 'who can enter this event', term && `matches “${term}”`].filter(Boolean).join(' ')}${term ? '' : ' was found'}.`
                  : searchAll && !term && !club
                    ? 'Type at least 2 letters to search everyone registered on EdgeTime.'
                    : !term && groups.length === 0
                      ? 'Nobody else on your athlete list can enter this event. Type a name to create a new athlete.'
                      : null}
          </p>
          {term.length >= 2 && !searching && (
            <div className="sticky bottom-0 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-line px-3 py-3">
              {groups.length > 0 && <span className="text-[15px] text-muted-foreground">Not the right person?</span>}
              <Button type="button" variant={groups.length > 0 ? 'outline' : 'default'} onClick={startCreating} className="h-auto min-h-11 max-w-full whitespace-normal py-2 text-left">
                <UserPlus aria-hidden="true" />
                <span className="min-w-0 break-words">Create “{term}”</span>
              </Button>
            </div>
          )}
        </div>
        {state.fieldErrors?.athlete && ticked.length === 0 && (
          <p id="athlete-error" className="text-sm font-medium text-destructive">
            {state.fieldErrors.athlete}
          </p>
        )}
      </div>
      {creating && (
        <CreateAthleteForm
          key={JSON.stringify(creating)}
          competitionId={competitionId}
          eventId={eventId}
          create={create}
          state={creating}
          action={action}
          pending={pending}
          onCancel={() => {
            setCreating(null)
            search.current?.focus()
          }}
        />
      )}
      <form action={action} hidden={creating !== null}>
        <input type="hidden" name="competition_id" value={competitionId} />
        <input type="hidden" name="competition_event_id" value={eventId} />
        {ticked.map((c) => (
          <input key={c.value} type="hidden" name="athlete" value={c.value} />
        ))}
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? 'Entering…' : ticked.length === 0 ? 'Enter ticked athletes' : `Enter ${ticked.length} ${ticked.length === 1 ? 'athlete' : 'athletes'}`}
        </Button>
      </form>
    </div>
  )
}

/** `sex` is null for a mixed event: the form asks. */
type CreateOptions = { sex: AthleteSex | null; country: string; countries: { code: string; name: string }[]; clubs: string[] }

/** Creates someone on the organization's athlete list and enters them in the event, which decides their sex unless it is mixed. No event: registers them only. */
function CreateAthleteForm({ competitionId, eventId, create, state, action, pending, onCancel }: { competitionId: string; eventId: string | null; create: CreateOptions; state: FormState; action: (form: FormData) => void; pending: boolean; onCancel: () => void }) {
  const v = state.values ?? {}
  const errors = state.fieldErrors ?? {}
  const [newClub, setNewClub] = useState<{ typed: string; choose: (club: string) => void } | null>(null)
  return (
    <>
    <form action={action} aria-labelledby="create-athlete" className={cn('grid gap-5', eventId && 'rounded-md border border-sprint/40 bg-ice/40 p-4 sm:p-5')} noValidate>
      <div>
        <h4 id="create-athlete" className="text-[18px] font-bold italic text-night">
          Create a new athlete
        </h4>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {!eventId ? 'Saved' : create.sex ? <>Added as <span className={cn('font-semibold', nameColor(create.sex))}>{ATHLETE_SEX_LABEL[create.sex].toLowerCase()}</span>, entered in this event and saved</> : 'Entered in this event and saved'} to your athlete list. Check the details: afterwards only EdgeTime support can change them.
        </p>
      </div>
      <Message state={state} />
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="competition_event_id" value={eventId ?? ''} />
      {create.sex ? (
        <input type="hidden" name="sex" value={create.sex} />
      ) : (
        <fieldset>
          <legend className="text-[15px] font-semibold text-night">{eventId ? 'Runs as' : 'Sex'}</legend>
          <div className="mt-1 flex gap-6">
            {(['female', 'male'] as const).map((s) => (
              <label key={s} className={cn('flex min-h-11 items-center gap-2.5 font-semibold', nameColor(s))}>
                <input type="radio" name="sex" value={s} defaultChecked={v.sex === s} className="size-5 accent-sprint-deep" />
                {ATHLETE_SEX_LABEL[s]}
              </label>
            ))}
          </div>
          {errors.sex && <p className="text-[15px] text-destructive">{errors.sex}</p>}
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <Field name="firstName" label="First name" autoComplete="off" autoFocus maxLength={NAME_MAX} defaultValue={v.firstName} error={errors.firstName} />
        <Field name="lastName" label="Last name" autoComplete="off" maxLength={NAME_MAX} defaultValue={v.lastName} error={errors.lastName} />
        <Field name="dateOfBirth" label="Date of birth" required type="date" defaultValue={v.dateOfBirth} error={errors.dateOfBirth} />
        <div className="grid gap-1.5">
          <label htmlFor="countryCode" className="text-[15px] font-semibold text-night">
            Country they represent
          </label>
          <Select id="countryCode" name="countryCode" defaultValue={v.countryCode ?? create.country}>
            <option value="">Not set</option>
            {create.countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <ClubPicker name="club" label="Club or school" hint="Pick their club, create it if it is missing, or choose Unattached." clubs={create.clubs} defaultValue={v.club} error={errors.club} onCreate={(typed, choose) => setNewClub({ typed, choose })} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {eventId ? (pending ? 'Creating…' : 'Create and enter') : pending ? 'Registering…' : 'Register athlete'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="w-full sm:w-auto">
          {eventId ? 'Cancel' : 'Close'}
        </Button>
      </div>
    </form>
    {newClub && (
      <Modal onClose={() => setNewClub(null)}>
        {(close) => (
          <NewClubForm
            competitionId={competitionId}
            create={create}
            typed={newClub.typed}
            note="It joins the list of clubs on EdgeTime and is chosen for this athlete."
            onClose={close}
            onMade={(club) => {
              newClub.choose(club)
              close()
            }}
          />
        )}
      </Modal>
    )}
    </>
  )
}

/** Creates a club that is not on the list; `onMade` gets its name. */
function NewClubForm({ competitionId, create, typed, note, onClose, onMade }: { competitionId: string; create: CreateOptions; typed: string; note: string; onClose: () => void; onMade: (club: string) => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const next = await createClub(prev, form)
    if (next.status === 'success' && next.values?.name) onMade(next.values.name)
    return next
  }, IDLE)
  const v = state.values ?? { name: typed, country: create.country }
  const errors = state.fieldErrors ?? {}
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-5" noValidate>
      <div>
        <h4 id="ask-title" className="text-[20px] font-bold italic text-night">
          Create a new club
        </h4>
        <p className="mt-1 text-[15px] text-muted-foreground">{note}</p>
      </div>
      <Message state={state} />
      <input type="hidden" name="competition_id" value={competitionId} />
      <Field name="name" id="club-name" label="Full name of the club, school or organization" autoComplete="off" autoFocus required maxLength={CLUB_NAME_MAX} defaultValue={v.name} error={errors.name} />
      <Field name="shortName" id="club-short" label="Short name (optional)" hint="Shown where space is tight, for example LAGSP." autoComplete="off" maxLength={CLUB_SHORT_MAX} defaultValue={v.shortName} error={errors.shortName} />
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <div className="grid gap-1.5">
          <label htmlFor="club-country" className="text-[15px] font-semibold text-night">
            Country
          </label>
          <Select id="club-country" name="country" required defaultValue={v.country} aria-invalid={errors.country ? true : undefined} aria-describedby={errors.country ? 'club-country-error' : undefined}>
            <option value="">Choose a country</option>
            {create.countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
          {errors.country && (
            <p id="club-country-error" className="text-sm font-medium text-destructive">
              {errors.country}
            </p>
          )}
        </div>
        <Field name="city" id="club-city" label="Town or city (optional)" autoComplete="off" maxLength={CITY_MAX} defaultValue={v.city} error={errors.city} />
      </div>
      <Ask onClose={onClose}>
        <Button type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create club'}
        </Button>
      </Ask>
    </form>
  )
}

/** The button on top of the entries page: registers an athlete or a club, without entering anyone in an event. */
export function RegisterButton({ competitionId, create, className }: { competitionId: string; create: CreateOptions; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} className={className}>
        <UserPlus aria-hidden="true" />
        Register an athlete or club
      </Button>
      {open && (
        <Modal labelledBy="register-title" onClose={() => setOpen(false)}>
          {(close) => <RegisterPanel competitionId={competitionId} create={create} onClose={close} />}
        </Modal>
      )}
    </>
  )
}

function RegisterPanel({ competitionId, create, onClose }: { competitionId: string; create: CreateOptions; onClose: () => void }) {
  const [what, setWhat] = useState<'athlete' | 'club'>('athlete')
  const [done, setDone] = useState<string>()
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const next = await createEntrant(prev, form)
    // Together with the new state, so the fresh form appears once and nothing typed in it is lost.
    startTransition(() => setDone(next.status === 'success' ? next.message : undefined))
    return next.status === 'success' ? { ...next, message: undefined } : next
  }, IDLE)
  const top = useRef<HTMLDivElement>(null)
  // The next empty form takes the focus, which would leave the message out of sight on a phone.
  useEffect(() => {
    if (done) top.current?.scrollIntoView({ block: 'end' })
  }, [done])
  return (
    <div className="grid gap-5">
      <div ref={top} className="grid gap-4">
        <h2 id="register-title" className="text-[22px] font-bold italic leading-tight">
          Register an athlete or club
        </h2>
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">What do you want to register?</legend>
          {(['athlete', 'club'] as const).map((w) => (
            <label
              key={w}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-input bg-line px-3 font-semibold text-night has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
            >
              <input
                type="radio"
                name="what"
                checked={what === w}
                onChange={() => {
                  setWhat(w)
                  setDone(undefined)
                }}
                className="size-5 accent-sprint-deep"
              />
              {w === 'athlete' ? 'Athlete' : 'Club'}
            </label>
          ))}
        </fieldset>
        {done && <FormMessage tone="success">{done}</FormMessage>}
      </div>
      {what === 'athlete' ? (
        <CreateAthleteForm key={JSON.stringify([state, done])} competitionId={competitionId} eventId={null} create={create} state={state} action={action} pending={pending} onCancel={onClose} />
      ) : (
        <NewClubForm
          key={done}
          competitionId={competitionId}
          create={create}
          typed=""
          note="It joins the list of clubs on EdgeTime, so you can choose it for athletes."
          onClose={onClose}
          onMade={(club) => setDone(`${club} is on your list of clubs.`)}
        />
      )}
    </div>
  )
}

/** Marks an athlete someone added by hand, so the organizer can tell them from people with an account or a coach. */
export function AddedBy({ name }: { name: string }) {
  return <span className="mt-1 inline-block max-w-full truncate rounded-sm bg-ice px-2 py-0.5 text-sm font-medium text-night">Added by {name}</span>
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
        {pending ? 'Saving…' : 'Save athletes'}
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

const START_CHOICE = 'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-[16px] hover:bg-ice/60 has-[:checked]:bg-ice has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sprint-deep'

/** Numbers everyone without a bib, after asking where to start. `numbered` and `highest`: the bibs given so far. */
export function BibAllocationForm({
  competitionId,
  numbered,
  highest,
  ageGroups,
}: {
  competitionId: string
  numbered: number
  highest: number
  ageGroups: { id: string; name: string }[]
}) {
  const [asking, setAsking] = useState(false)
  const [from, setFrom] = useState<'one' | 'after' | 'other'>('one')
  const [other, setOther] = useState('')
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const next = await allocateBibs(prev, form)
    if (next.status === 'success') setAsking(false)
    return next
  }, IDLE)
  const values = state.values ?? {}
  const error = state.fieldErrors?.start
  const choices = [
    { value: 'one' as const, label: 'From 1' },
    ...(numbered > 0 && highest < BIB_MAX ? [{ value: 'after' as const, label: `From ${highest + 1}, after the highest number given` }] : []),
    { value: 'other' as const, label: 'From another number' },
  ]
  return (
    <form key={JSON.stringify(state)} action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="start" value={from === 'one' ? '1' : from === 'after' ? String(highest + 1) : other.trim()} />
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-[14rem_14rem] lg:grid-cols-[14rem_14rem_auto] sm:items-end">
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
        <Button type="button" onClick={() => setAsking(true)} className="sm:justify-self-start">
          Number athletes without a bib
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        You choose the first number next. For ranges, number one age group at a time with its own start, for example 100 for U17 and 200 for seniors.
      </p>
      {asking && (
        <Modal onClose={() => setAsking(false)}>
          {(close) => (
            <>
              <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
                Where should the numbers start?
              </h2>
              <p className="mt-3 text-[16px]">
                {numbered === 0
                  ? 'Nobody has a number yet.'
                  : `${numbered === 1 ? `1 athlete already has a number (${highest}) and keeps it.` : `${numbered} athletes already have a number and keep it.`} Only athletes without one get a new number, and numbers already given are skipped.`}
              </p>
              <fieldset className="mt-4 grid gap-1">
                <legend className="sr-only">First number</legend>
                {choices.map((c) => (
                  <label key={c.value} className={START_CHOICE}>
                    <input type="radio" name="from" value={c.value} checked={from === c.value} onChange={() => setFrom(c.value)} className="size-4 shrink-0 accent-sprint-deep" />
                    {c.label}
                  </label>
                ))}
              </fieldset>
              {from === 'other' && (
                <div className="mt-3 max-w-40">
                  <Field name="other" label="First number" inputMode="numeric" value={other} onChange={(e) => setOther(e.target.value)} error={error} />
                </div>
              )}
              <Ask onClose={close}>
                <Button type="submit" disabled={pending}>
                  {pending ? 'Numbering…' : 'Give numbers'}
                </Button>
              </Ask>
            </>
          )}
        </Modal>
      )}
    </form>
  )
}

/** One athlete's bib. It saves when you leave the box; Enter goes to the next athlete. */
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
  const { drafts, errors, note, saving, run, type, forget, box } = useBoxes(false)
  const saved = number === null ? '' : String(number)
  const leave = () => {
    const value = drafts.bib?.trim()
    if (value === undefined) return
    if (value === saved) return forget('bib')
    type('bib', value)
    run(() => saveBib(competitionId, athleteId, value), { bib: value }, 'bib')
  }
  return (
    <div className="flex w-36 flex-wrap items-center gap-2">
      <input
        {...box('bib', saved, 'bib', leave)}
        inputMode="numeric"
        maxLength={5}
        placeholder="—"
        aria-label={`Bib number for ${label}`}
        className={`${SMALL_INPUT} h-11 w-20 text-center font-display text-[17px] font-bold`}
      />
      <span role="status">
        {saving ? (
          <LoaderCircle aria-label="Saving" className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
        ) : note?.tone === 'saved' ? (
          <Check aria-label="Saved" className="size-4 text-sprint-deep" />
        ) : null}
      </span>
      {errors.bib && (
        <span role="alert" className="basis-full text-sm font-medium text-destructive">
          {errors.bib}
        </span>
      )}
    </div>
  )
}
