'use client'

import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, Lock, Ruler, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { type EventChange, removeAgeGroup, removeEvent, saveEvents, setEventHidden, setHurdleHeight } from '@/app/(app)/competitions/program-actions'
import { EventFacts } from '@/components/competitions/event-facts'
import { AgeGroupForm } from '@/components/competitions/program-forms'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { eventAllowed, eventGroup, type EventCategory, type EventSex, PROGRAMME, SEX_LABEL } from '@/lib/events'
import { type AgeRange, heightText, isHurdles, standardHurdle } from '@/lib/hurdles'
import { cn } from '@/lib/utils'

export type BoardDef = { code: string; name: string; category: EventCategory; uses_lanes: boolean; road_race_profile: boolean; only_sex: EventSex | null }
export type BoardEvent = {
  id: string
  code: string
  sex: EventSex
  ageGroupId: string | null
  hidden: boolean
  /** This meet's own hurdle height; null for the standard one. */
  hurdleCm: number | null
  /** "Heats, Final". */
  rounds: string
  /** Has rounds beyond the first final, or times: unticking asks first. */
  planned: boolean
  entries: number
  waiting: number
}
export type BoardAge = { id: string; name: string; range: string; ages: AgeRange | null }
export type BoardView = 'all' | 'meet'

const GENDERS: EventSex[] = ['men', 'women', 'mixed']
const NO_AGE = ''
const keyOf = (code: string, sex: EventSex, age: string | null) => `${code}|${sex}|${age ?? NO_AGE}`
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
/** "12 athletes, 2 requests": why an event cannot simply be unticked. */
const people = (e: BoardEvent) =>
  [e.entries && count(e.entries, 'entry', 'entries'), e.waiting && count(e.waiting, 'request', 'requests')].filter(Boolean).join(', ')

/** The age group most of a gender's events are in, or the first one: always one that can be ticked, when there is one. */
function busiestAge(events: BoardEvent[], ages: BoardAge[], sex: EventSex): string {
  const size = (a: BoardAge) => events.filter((e) => e.sex === sex && e.ageGroupId === a.id).length
  return [...ages].sort((a, b) => size(b) - size(a))[0]?.id ?? NO_AGE
}

/**
 * The meet's programme: pick a gender, tick its events. Ticks save by themselves, a moment after the last one.
 * "In this meet" lists what is ticked, to hide or remove.
 */
export function EventsBoard({
  competitionId,
  catalogue,
  ages,
  events,
  canManage,
  initialSex,
  initialView,
}: {
  competitionId: string
  catalogue: BoardDef[]
  ages: BoardAge[]
  events: BoardEvent[]
  canManage: boolean
  initialSex: EventSex
  initialView: BoardView
}) {
  const [sex, setSex] = useState(initialSex)
  const [view, setView] = useState<BoardView>(canManage ? initialView : 'meet')
  const [pickedGroup, setGroup] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [age, setAge] = useState(() => busiestAge(events, ages, initialSex))
  const [editAges, setEditAges] = useState(false)
  const [asking, setAsking] = useState<string | null>(null)
  const [copyFrom, setCopyFrom] = useState('')
  const [note, setNote] = useState<{ tone: 'saved' | 'error'; text: string } | null>(null)
  const [saving, startSaving] = useTransition()
  // Ticks the page's data does not show yet: true for ticked, false for unticked.
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map())
  const queue = useRef(new Map<string, EventChange>())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Fresh data: forget the ticks it already includes, and move to an age group that was just added.
  const [seen, setSeen] = useState({ events, ages })
  if (seen.events !== events || seen.ages !== ages) {
    const saved = new Set(events.map((e) => keyOf(e.code, e.sex, e.ageGroupId)))
    setChanged(new Map([...changed].filter(([key, on]) => saved.has(key) !== on)))
    const added = ages.find((a) => !seen.ages.some((b) => b.id === a.id))
    if (added) {
      setAge(added.id)
      setEditAges(false)
    } else if (age !== NO_AGE && !ages.some((a) => a.id === age)) setAge(busiestAge(events, ages, sex))
    setSeen({ events, ages })
  }

  const saved = useMemo(() => new Map(events.map((e) => [keyOf(e.code, e.sex, e.ageGroupId), e])), [events])
  const ticks = useMemo(() => {
    const all = new Set(saved.keys())
    for (const [key, on] of changed) if (on) all.add(key)
      else all.delete(key)
    return all
  }, [saved, changed])
  const defs = useMemo(() => new Map(catalogue.map((d) => [d.code, d])), [catalogue])

  useEffect(() => {
    const pending = queue.current
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.size > 0) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      clearTimeout(timer.current)
      // Leaving within the moment before a save: send what is left.
      if (pending.size > 0) void saveEvents(competitionId, [...pending.values()])
    }
  }, [competitionId])

  const send = () => {
    const batch = new Map(queue.current)
    queue.current.clear()
    startSaving(async () => {
      const result = await saveEvents(competitionId, [...batch.values()]).catch(() => ({ message: 'Not saved. Check your connection, then tick again.', kept: undefined }))
      startSaving(() => {
        const failed = result.message ? (result.kept ?? [...batch.keys()]) : []
        if (failed.length) setChanged((now) => new Map([...now].filter(([key]) => !failed.includes(key) || queue.current.has(key))))
        setNote(result.message ? { tone: 'error', text: result.message } : (before) => (before?.tone === 'saved' ? before : { tone: 'saved', text: 'Saved' }))
      })
    })
  }

  const change = (codes: string[], on: boolean) => {
    const next = new Map(changed)
    for (const code of codes) {
      const key = keyOf(code, sex, age)
      next.set(key, on)
      queue.current.set(key, { code, sex, ageGroupId: age || null, on })
    }
    setChanged(next)
    setNote(null)
    setAsking(null)
    clearTimeout(timer.current)
    timer.current = setTimeout(send, 700)
  }

  const show = (nextSex: EventSex, nextView: BoardView) => {
    if (nextSex !== sex && !events.some((e) => e.sex === nextSex && (e.ageGroupId ?? NO_AGE) === age) && age === NO_AGE) setAge(busiestAge(events, ages, nextSex))
    setSex(nextSex)
    setView(nextView)
    setNote(null)
    setAsking(null)
    setCopyFrom('')
    window.history.replaceState(null, '', `?g=${nextSex}${nextView === 'meet' ? '&view=meet' : ''}`)
  }

  const words = query.trim().toLowerCase()
  const matches = (d: BoardDef, label: string) => !words || d.name.toLowerCase().includes(words) || label.toLowerCase().includes(words)
  const countFor = (s: EventSex) => [...ticks].filter((key) => key.split('|')[1] === s).length

  // Every kind of event this gender can have, with how many are ticked, for the list at the side.
  const sections = PROGRAMME.map((section) => ({
    label: section.label,
    groups: section.groups
      .map((g) => ({
        ...g,
        defs: catalogue.filter((d) => eventGroup(d) === g.id && (eventAllowed(d, sex) || ticks.has(keyOf(d.code, sex, age)))),
        rows: events.filter((e) => e.sex === sex && defs.has(e.code) && eventGroup(defs.get(e.code)!) === g.id),
      }))
      .map((g) => ({ ...g, ticked: view === 'meet' ? g.rows.length : g.defs.filter((d) => ticks.has(keyOf(d.code, sex, age))).length }))
      .filter((g) => (view === 'meet' ? g.rows.length > 0 : g.defs.length > 0)),
  })).filter((s) => s.groups.length > 0)
  // Mixed has no combined events, for example: a kind this gender lacks shows everything.
  const group = sections.some((s) => s.groups.some((g) => g.id === pickedGroup)) ? pickedGroup : null
  const shown = sections
    .map((s) => ({
      ...s,
      groups: s.groups
        .filter((g) => words || !group || g.id === group)
        .map((g) => ({ ...g, defs: g.defs.filter((d) => matches(d, `${s.label} ${g.label}`)), rows: g.rows.filter((e) => matches(defs.get(e.code)!, `${s.label} ${g.label}`)) }))
        .filter((g) => (view === 'meet' ? g.rows.length > 0 : g.defs.length > 0)),
    }))
    .filter((s) => s.groups.length > 0)

  const picked = ages.find((a) => a.id === age)
  const ageName = picked?.name
  const pick = ageName ? `${SEX_LABEL[sex]}, ${ageName}` : SEX_LABEL[sex]
  const oldEvents = events.some((e) => e.sex === sex && e.ageGroupId === null)
  const canTick = canManage && age !== NO_AGE
  const tickedIn = (ageId: string) => [...ticks].filter((key) => key.endsWith(`|${sex}|${ageId}`)).length
  const tickedHere = tickedIn(age)

  // Other gender and age group picks that have events, to start this one from.
  const sources = GENDERS.flatMap((s) =>
    ages.flatMap((a) => {
      const codes = [...ticks].filter((key) => key.endsWith(`|${s}|${a.id}`)).map((key) => key.split('|')[0]!)
      return codes.length && !(s === sex && a.id === age) ? [{ id: `${s}|${a.id}`, label: `${SEX_LABEL[s]}, ${a.name}`, codes }] : []
    }),
  )
  const source = sources.find((s) => s.id === copyFrom) ?? sources[0]
  const copy = () => {
    if (!source) return
    const fits = source.codes.filter((code) => defs.has(code) && eventAllowed(defs.get(code)!, sex))
    const left = source.codes.filter((code) => !fits.includes(code)).map((code) => defs.get(code)?.name ?? code)
    change(fits, true)
    if (left.length) setNote({ tone: 'saved', text: `Copied, without ${left.join(', ')}: not held for ${SEX_LABEL[sex].toLowerCase()}.` })
  }

  const status = saving ? (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
      Saving…
    </span>
  ) : note ? (
    <span className={cn('flex items-start gap-1.5', note.tone === 'error' ? 'text-destructive' : 'text-sprint-deep')}>
      {note.tone === 'error' ? <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> : <Check aria-hidden className="mt-0.5 size-4 shrink-0" />}
      {note.text}
    </span>
  ) : null

  const search = (
    <label className="relative block">
      <span className="sr-only">Search events</span>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events" className="pl-9" />
    </label>
  )

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-10">
      {/* Wide screens: everything to choose from stays at the side. */}
      <aside className="hidden xl:block">
        <div className="sticky top-8 grid max-h-[calc(100dvh-4rem)] content-start gap-6 overflow-y-auto pb-2 pl-px pr-1 [scrollbar-width:none]">
          <div className="p-0.5">{search}</div>
          <SideList title="Gender">
            {GENDERS.map((s) => (
              <SideButton key={s} active={s === sex} count={countFor(s)} onClick={() => show(s, view)}>
                <GenderText>{SEX_LABEL[s]}</GenderText>
              </SideButton>
            ))}
          </SideList>
          <SideList title="Show">
            {canManage && (
              <SideButton active={view === 'all' && !group} onClick={() => (setGroup(null), show(sex, 'all'))}>
                All events
              </SideButton>
            )}
            <SideButton active={view === 'meet' && !group} count={events.filter((e) => e.sex === sex).length} onClick={() => (setGroup(null), show(sex, 'meet'))}>
              In this meet
            </SideButton>
          </SideList>
          {sections.map((s) => (
            <SideList key={s.label} title={s.label}>
              {s.groups.map((g) => (
                <SideButton key={g.id} active={g.id === group} count={g.ticked || undefined} onClick={() => (setGroup(g.id === group ? null : g.id), setQuery(''))}>
                  {g.label}
                </SideButton>
              ))}
            </SideList>
          ))}
        </div>
      </aside>

      <section aria-labelledby="add-events" className="min-w-0">
        {/* Phones and tablets: the same choices, above the events. */}
        <div className="mb-6 grid gap-3 xl:hidden">
          <div role="group" aria-label="Gender" className="grid grid-cols-3 gap-2">
            {GENDERS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === sex}
                onClick={() => show(s, view)}
                className={cn(
                  'flex h-12 items-center justify-center gap-2 rounded-md border text-[16px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                  s === sex ? 'border-sprint-deep bg-ice shadow-[inset_0_-3px_0_var(--color-sprint-deep)]' : 'border-border bg-line',
                )}
              >
                <GenderText>{SEX_LABEL[s]}</GenderText>
                <span className="text-[14px] font-medium tabular-nums text-muted-foreground">{countFor(s)}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              aria-label="Kind of event"
              value={group ?? view}
              onChange={(e) => {
                const v = e.target.value
                if (v === 'all' || v === 'meet') {
                  setGroup(null)
                  show(sex, v)
                } else setGroup(v)
              }}
            >
              {canManage && <option value="all">All events</option>}
              <option value="meet">In this meet</option>
              {sections.map((s) => (
                <optgroup key={s.label} label={s.label}>
                  {s.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                      {g.ticked ? ` (${g.ticked})` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
            {search}
          </div>
        </div>

        <div className="flex min-h-8 flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <h2 id="add-events" className="text-[22px] font-bold italic leading-tight">
            <GenderText>{view === 'meet' ? `${SEX_LABEL[sex]}, in this meet` : pick}</GenderText>
          </h2>
          <p role="status" className="max-w-[60ch] text-[15px] font-medium">
            {status ?? (view === 'all' && canTick && <span className="text-muted-foreground">{tickedHere ? `${tickedHere} ticked` : 'Ticks save by themselves'}</span>)}
          </p>
        </div>

        {view === 'all' && (
          <div className="mt-3">
            <div role="group" aria-label="Age group" className="flex flex-wrap items-center gap-2">
              {[...ages, ...(oldEvents ? [{ id: NO_AGE, name: 'No age group', range: '', ages: null }] : [])].map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={a.id === age}
                  title={a.range || undefined}
                  onClick={() => (setAge(a.id), setAsking(null))}
                  className={cn(
                    'h-11 rounded-md border px-3.5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                    a.id === age ? 'border-sprint-deep bg-sprint-deep text-white' : 'border-border bg-line text-night hover:border-sprint-deep',
                  )}
                >
                  {a.name}
                  {tickedIn(a.id) > 0 && <span className={cn('ml-2 text-[14px] font-medium tabular-nums', a.id === age ? 'text-white/80' : 'text-muted-foreground')}>{tickedIn(a.id)}</span>}
                </button>
              ))}
              {ages.length > 0 && (
                <Button type="button" variant="ghost" aria-expanded={editAges} aria-controls="age-groups" onClick={() => setEditAges(!editAges)}>
                  {editAges ? 'Close age groups' : 'Add or remove age groups'}
                </Button>
              )}
            </div>
            {(editAges || ages.length === 0) && (
              <div id="age-groups" className="mt-3 rounded-lg border border-border bg-line p-4 sm:p-5">
                {ages.length === 0 && (
                  <p className="mb-4 max-w-[60ch] text-[16px] text-night">
                    <span className="font-semibold">Start with an age group.</span> Every event is for one, for example Senior or U18. Then tick its events.
                  </p>
                )}
                {ages.length > 0 && (
                  <ul className="mb-4 divide-y divide-border">
                    {ages.map((a) => (
                      <li key={a.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 py-1.5">
                        <span>
                          <span className="font-semibold text-night">{a.name}</span>
                          <span className="ml-3 text-[15px] text-muted-foreground">{a.range}</span>
                        </span>
                        {[...ticks].some((key) => key.endsWith(`|${a.id}`)) ? (
                          <span className="text-[14px] text-muted-foreground">Has events</span>
                        ) : (
                          <ConfirmAction
                            action={removeAgeGroup}
                            fields={{ id: a.id, competition_id: competitionId }}
                            label="Remove"
                            question="Remove?"
                            confirmLabel="Yes, remove"
                            pendingLabel="Removing…"
                            summary={`age group ${a.name}`}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <AgeGroupForm competitionId={competitionId} taken={ages.map((a) => a.name)} />
              </div>
            )}
            {age === NO_AGE && ages.length > 0 && (
              <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
                These were added before events needed an age group. You can untick them here; to add events, pick an age group first.
              </p>
            )}
            {canTick && tickedHere === 0 && source && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-sprint/40 bg-ice/60 px-4 py-3">
                <label htmlFor="copy-from" className="text-[15px] font-semibold text-night">
                  Same events as
                </label>
                <Select id="copy-from" value={source.id} onChange={(e) => setCopyFrom(e.target.value)} className="w-auto min-w-44">
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </Select>
                <Button type="button" variant="outline" onClick={copy}>
                  Tick {count(source.codes.length, 'event', 'events')}
                </Button>
              </div>
            )}
          </div>
        )}

        {shown.length === 0 && (
          <p className="mt-6 max-w-[60ch] text-[17px] text-muted-foreground">
            {words ? `No event matches “${query.trim()}”.` : canManage ? `Nothing ticked for ${SEX_LABEL[sex].toLowerCase()} yet. Choose All events to tick some.` : 'No events have been added yet.'}
          </p>
        )}

        <div className="mt-5 grid gap-6">
          {shown.map((s) => (
            <div key={s.label} className="rounded-lg border border-border border-t-[3px] border-t-sprint bg-line px-4 pb-5 pt-4 sm:px-6">
              <h3 className="text-[20px] font-bold italic leading-tight text-night">{s.label}</h3>
              {s.groups.map((g) => (
                <div key={g.id} role="group" aria-labelledby={`group-${g.id}`} className="mt-4">
                  <h4 id={`group-${g.id}`} className="border-b border-border pb-1.5 text-[15px] font-semibold text-night/75">
                    {g.label}
                  </h4>
                  {view === 'meet' ? (
                    <ul className="divide-y divide-border">
                      {g.rows.map((e) => (
                        <MeetRow key={e.id} e={e} name={defs.get(e.code)!.name} age={ages.find((a) => a.id === e.ageGroupId) ?? null} competitionId={competitionId} canManage={canManage} />
                      ))}
                    </ul>
                  ) : (
                    <ul className="mt-1.5 [column-gap:0.5rem] [column-width:8.5rem] sm:[column-gap:1.5rem] sm:[column-width:12.5rem]">
                      {g.defs.map((d) => {
                        const key = keyOf(d.code, sex, age)
                        const on = ticks.has(key)
                        const event = saved.get(key)
                        const locked = on && event ? people(event) : ''
                        if (asking === key)
                          return (
                            <li key={d.code} className="my-1 break-inside-avoid rounded-md border border-destructive/40 p-2.5 text-[15px] text-night">
                              Remove {d.name}? Its rounds and times go too.
                              <span className="mt-2 flex gap-2">
                                <Button type="button" size="sm" className="bg-destructive hover:bg-destructive/85" onClick={() => change([d.code], false)}>
                                  Remove
                                </Button>
                                <Button type="button" size="sm" variant="ghost" autoFocus onClick={() => setAsking(null)}>
                                  Keep
                                </Button>
                              </span>
                            </li>
                          )
                        const disabled = Boolean(locked) || (!on && !canTick)
                        return (
                          <li key={d.code} className="break-inside-avoid">
                            <label
                              className={cn(
                                'flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 xl:min-h-10',
                                on && 'bg-ice',
                                disabled ? 'cursor-default' : 'cursor-pointer hover:bg-ice/60',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={on}
                                disabled={disabled}
                                onChange={() => (on && event?.planned ? setAsking(key) : change([d.code], !on))}
                                className="size-5 shrink-0 accent-sprint-deep"
                              />
                              <span className={cn('min-w-0 text-[15px] leading-snug', on ? 'font-semibold text-night' : disabled ? 'text-muted-foreground' : 'text-night')}>
                                {d.name}
                                <EventFacts code={d.code} sex={sex} ages={picked?.ages ?? null} hurdleCm={event?.hurdleCm ?? null} className="text-[13px]" />
                                {locked && (
                                  <span className="flex items-center gap-1 text-[13px] font-normal text-muted-foreground">
                                    <Lock aria-hidden className="size-3 shrink-0" />
                                    {locked}
                                  </span>
                                )}
                                {on && event?.hidden && (
                                  <span className="flex items-center gap-1 text-[13px] font-normal text-muted-foreground">
                                    <EyeOff aria-hidden className="size-3 shrink-0" />
                                    Hidden from the public
                                  </span>
                                )}
                              </span>
                            </label>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        {view === 'all' && canManage && (
          <p className="mt-5 max-w-[65ch] text-[15px] text-muted-foreground">
            Each event starts with a final. Add heats and times on the Schedule page. Events with entries or requests are locked, so nobody is removed by a stray tap; to remove one anyway, choose In this meet.
          </p>
        )}
        {view === 'meet' && canManage && events.length > 0 && (
          <p className="mt-5 max-w-[65ch] text-[15px] text-muted-foreground">
            Hidden events stay in the console but don&apos;t appear anywhere on the public site, and athletes can&apos;t ask to enter them.
          </p>
        )}
      </section>
    </div>
  )
}

function SideList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-1.5 text-[15px] font-bold text-night">{title}</p>
      <ul className="border-l border-border">{children}</ul>
    </div>
  )
}

/** One choice at the side, marked like an assigned lane when it is picked, as on the Details page. */
function SideButton({ active, count: n, onClick, children }: { active: boolean; count?: number; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={active}
        onClick={onClick}
        className={cn(
          'relative flex min-h-9 w-full items-center justify-between gap-3 rounded-r-md py-1 pl-4 pr-2 text-left text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40',
          active ? 'bg-ice font-semibold text-night' : 'font-medium text-muted-foreground hover:bg-ice/60 hover:text-night',
        )}
      >
        {active && <span aria-hidden="true" className="absolute inset-y-0 -left-px w-[3px] bg-sprint-deep" />}
        <span>{children}</span>
        {n !== undefined && <span className="text-[13px] font-medium tabular-nums text-muted-foreground">{n}</span>}
      </button>
    </li>
  )
}

function MeetRow({ e, name, age, competitionId, canManage }: { e: BoardEvent; name: string; age: BoardAge | null; competitionId: string; canManage: boolean }) {
  const [heightOpen, setHeightOpen] = useState(false)
  const label = `${name}, ${SEX_LABEL[e.sex]}${age ? ` ${age.name}` : ''}`
  const hurdles = isHurdles(e.code)
  const standard = standardHurdle(e.code, e.sex, age?.ages ?? null)
  const inIt = people(e)
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
      <span className="min-w-0">
        <span className="font-semibold text-night">{name}</span>
        {age && <span className="text-[15px] text-night">, {age.name}</span>}
        {e.hidden && (
          <span className="ml-3 inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
            <EyeOff aria-hidden className="size-4 shrink-0" />
            Hidden from the public
          </span>
        )}
        <span className="block text-[15px] text-muted-foreground">{[e.rounds, inIt].filter(Boolean).join('. ')}</span>
        <EventFacts code={e.code} sex={e.sex} ages={age?.ages ?? null} hurdleCm={e.hurdleCm} className="text-[15px]" />
        {hurdles && standard === null && e.hurdleCm === null && <span className="block text-[15px] text-muted-foreground">Hurdle height not set</span>}
      </span>
      {canManage && (
        <span className="flex flex-wrap items-center gap-1">
          {hurdles && (
            <Button type="button" size="sm" variant="ghost" className="text-muted-foreground" aria-expanded={heightOpen} aria-label={`Hurdle height of ${label}`} onClick={() => setHeightOpen(!heightOpen)}>
              <Ruler aria-hidden />
              Height
            </Button>
          )}
          <form action={setEventHidden}>
            <input type="hidden" name="id" value={e.id} />
            <input type="hidden" name="competition_id" value={competitionId} />
            <input type="hidden" name="g" value={e.sex} />
            <input type="hidden" name="hidden" value={e.hidden ? 'false' : 'true'} />
            <Button type="submit" size="sm" variant="ghost" className="text-muted-foreground" aria-label={`${e.hidden ? 'Show' : 'Hide'} ${label} ${e.hidden ? 'to' : 'from'} the public`}>
              {e.hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
              {e.hidden ? 'Show' : 'Hide'}
            </Button>
          </form>
          <ConfirmAction
            action={removeEvent}
            fields={{ id: e.id, competition_id: competitionId, g: e.sex }}
            label="Remove"
            question={inIt ? `Remove it with its ${inIt}?` : 'Remove?'}
            confirmLabel="Yes, remove"
            pendingLabel="Removing…"
            summary={label}
          />
        </span>
      )}
      {heightOpen && (
        <form action={setHurdleHeight} className="flex w-full flex-wrap items-end gap-3 rounded-md bg-ice/60 p-3">
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="competition_id" value={competitionId} />
          <input type="hidden" name="g" value={e.sex} />
          <label className="grid gap-1 text-[15px] font-semibold text-night">
            Hurdle height in cm
            <Input name="height" inputMode="decimal" autoFocus autoComplete="off" maxLength={5} defaultValue={e.hurdleCm ?? ''} placeholder={standard?.toFixed(1) ?? '76.2'} aria-describedby={`height-${e.id}`} className="w-36" />
          </label>
          <Button type="submit">Save height</Button>
          <span id={`height-${e.id}`} className="basis-full text-[14px] text-muted-foreground">
            {standard === null ? 'There is no standard height for this one. Leave it empty to show none.' : `Leave it empty for the standard height, ${heightText(standard)}.`}
          </span>
        </form>
      )}
    </li>
  )
}
