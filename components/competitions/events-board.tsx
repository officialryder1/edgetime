'use client'

import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, Lock, Search } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react'
import { type EventChange, removeEvent, saveEvents, saveRaceLabel, setEventHidden } from '@/app/(app)/competitions/program-actions'
import { EventFacts } from '@/components/competitions/event-facts'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import type { CompetitionProfile } from '@/lib/competitions'
import { eventAllowed, eventGroup, type EventCategory, type EventSex, programmeOf, SEX_LABEL } from '@/lib/events'
import { type AgeRange, hasRaceLabel, RACE_LABELS, sizeText, standardSize } from '@/lib/hurdles'
import { cn } from '@/lib/utils'

export type BoardDef = { code: string; name: string; category: EventCategory; uses_lanes: boolean; road_race_profile: boolean; only_sex: EventSex | null; sport: CompetitionProfile; discipline: string | null }
export type BoardEvent = {
  id: string
  code: string
  sex: EventSex
  ageGroupId: string | null
  hidden: boolean
  /** This meet's own hurdle height or throwing weight; null for the standard one. */
  size: number | null
  /** The marathon's label; null when not chosen yet. */
  raceLabel: string | null
  /** "Heats, Final". */
  rounds: string
  /** Has rounds beyond the first final, or times: unticking asks first. */
  planned: boolean
  entries: number
  waiting: number
}
export type BoardAge = { id: string; name: string; ages: AgeRange }
export type BoardView = 'all' | 'meet'

const noChanges = () => () => {}
const GENDERS: EventSex[] = ['men', 'women', 'mixed']
const keyOf = (code: string, sex: EventSex) => `${code}|${sex}`
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
/** "12 athletes, 2 requests": why an event cannot simply be unticked. */
const people = (e: Pick<BoardEvent, 'entries' | 'waiting'>) =>
  [e.entries && count(e.entries, 'entry', 'entries'), e.waiting && count(e.waiting, 'request', 'requests')].filter(Boolean).join(', ')

/**
 * The meet's programme: pick a gender, tick its events. Ticks save by themselves, a moment after the last one. An event's
 * age groups are chosen on Schedule; here one tick stands for all of them.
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
  // Horses and dogs race mixed only, so a meet of theirs has no Men or Women to choose.
  const genders = GENDERS.filter((s) => catalogue.some((d) => eventAllowed(d, s)) || events.some((e) => e.sex === s))
  const [sex, setSex] = useState(genders.includes(initialSex) ? initialSex : (genders[0] ?? initialSex))
  const [view, setView] = useState<BoardView>(canManage ? initialView : 'meet')
  const [pickedGroup, setGroup] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [asking, setAsking] = useState<string | null>(null)
  // The marathon label just picked, until the page's data shows it.
  const [pickedLabel, setPickedLabel] = useState<string | null>(null)
  const [copyFrom, setCopyFrom] = useState('')
  const [note, setNote] = useState<{ tone: 'saved' | 'error'; text: string } | null>(null)
  const [saving, startSaving] = useTransition()
  // A box ticked before the page has loaded would look ticked and never be saved.
  const ready = useSyncExternalStore(noChanges, () => true, () => false)
  // Ticks the page's data does not show yet: true for ticked, false for unticked.
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map())
  const queue = useRef(new Map<string, EventChange[]>())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Fresh data: forget the ticks it already includes.
  const [seen, setSeen] = useState(events)
  if (seen !== events) {
    const saved = new Set(events.map((e) => keyOf(e.code, e.sex)))
    setChanged(new Map([...changed].filter(([key, on]) => saved.has(key) !== on)))
    setPickedLabel(null)
    setSeen(events)
  }

  const saved = useMemo(() => Map.groupBy(events, (e) => keyOf(e.code, e.sex)), [events])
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
      if (pending.size > 0) void saveEvents(competitionId, [...pending.values()].flat())
    }
  }, [competitionId])

  const send = () => {
    const batch = new Map(queue.current)
    queue.current.clear()
    startSaving(async () => {
      const result = await saveEvents(competitionId, [...batch.values()].flat()).catch(() => ({ message: 'Not saved. Check your connection, then tick again.', kept: undefined }))
      startSaving(() => {
        const failed = result.message ? (result.kept?.map((key) => key.split('|').slice(0, 2).join('|')) ?? [...batch.keys()]) : []
        if (failed.length) setChanged((now) => new Map([...now].filter(([key]) => !failed.includes(key) || queue.current.has(key))))
        setNote(result.message ? { tone: 'error', text: result.message } : (before) => (before?.tone === 'saved' ? before : { tone: 'saved', text: 'Saved' }))
      })
    })
  }

  const change = (codes: string[], on: boolean) => {
    const next = new Map(changed)
    for (const code of codes) {
      const key = keyOf(code, sex)
      next.set(key, on)
      const groups = on ? [null] : (saved.get(key)?.map((e) => e.ageGroupId) ?? [null])
      queue.current.set(key, groups.map((ageGroupId) => ({ code, sex, ageGroupId, on })))
    }
    setChanged(next)
    setNote(null)
    setAsking(null)
    clearTimeout(timer.current)
    timer.current = setTimeout(send, 700)
  }

  const label = (value: string) => {
    setPickedLabel(value)
    setNote(null)
    startSaving(async () => {
      const result = await saveRaceLabel(competitionId, value).catch(() => ({ message: 'Not saved. Check your connection, then choose again.' }))
      startSaving(() => {
        if (result.message) setPickedLabel(null)
        setNote(result.message ? { tone: 'error', text: result.message } : { tone: 'saved', text: 'Saved' })
      })
    })
  }

  const show = (nextSex: EventSex, nextView: BoardView) => {
    setSex(nextSex)
    setView(nextView)
    setNote(null)
    setAsking(null)
    setCopyFrom('')
    window.history.replaceState(null, '', `?g=${nextSex}${nextView === 'meet' ? '&view=meet' : ''}`)
  }

  const words = query.trim().toLowerCase()
  const matches = (d: BoardDef, label: string) => !words || d.name.toLowerCase().includes(words) || label.toLowerCase().includes(words)
  const countFor = (s: EventSex) => [...ticks].filter((key) => key.endsWith(`|${s}`)).length

  // Every kind of event this gender can have, with how many are ticked, for the list at the side.
  const sections = programmeOf(catalogue).map((section) => ({
    label: section.label,
    groups: section.groups
      .map((g) => ({
        ...g,
        defs: catalogue.filter((d) => eventGroup(d) === g.id && (eventAllowed(d, sex) || ticks.has(keyOf(d.code, sex)))),
        rows: events.filter((e) => e.sex === sex && defs.has(e.code) && eventGroup(defs.get(e.code)!) === g.id),
      }))
      .map((g) => ({ ...g, ticked: g.defs.filter((d) => ticks.has(keyOf(d.code, sex))).length }))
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

  const tickedHere = countFor(sex)

  // The other genders that have events, to start this one from.
  const sources = genders.flatMap((s) => {
    const codes = [...ticks].filter((key) => key.endsWith(`|${s}`)).map((key) => key.split('|')[0]!)
    return codes.length && s !== sex ? [{ id: s, label: SEX_LABEL[s], codes }] : []
  })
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
            {genders.map((s) => (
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
            <SideButton active={view === 'meet' && !group} count={countFor(sex)} onClick={() => (setGroup(null), show(sex, 'meet'))}>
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
          <div role="group" aria-label="Gender" className="grid auto-cols-fr grid-flow-col gap-2">
            {genders.map((s) => (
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
            <GenderText>{view === 'meet' ? `${SEX_LABEL[sex]}, in this meet` : SEX_LABEL[sex]}</GenderText>
          </h2>
          <p role="status" className="max-w-[60ch] text-[15px] font-medium">
            {status ?? (view === 'all' && canManage && <span className="text-muted-foreground">{tickedHere ? `${tickedHere} ticked` : 'Ticks save by themselves'}</span>)}
          </p>
        </div>

        {view === 'all' && canManage && (
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
            Tick the events of your meet. Then choose their age groups on the{' '}
            <Link href={`/competitions/${competitionId}/schedule`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Schedule page
            </Link>
            .
          </p>
        )}
        {view === 'all' && canManage && tickedHere === 0 && source && (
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
                        const key = keyOf(d.code, sex)
                        const on = ticks.has(key)
                        const held = (on && saved.get(key)) || []
                        const groups = ages.flatMap((a) => {
                          const event = held.find((e) => e.ageGroupId === a.id)
                          if (!event) return []
                          const size = event.size ?? standardSize(d.code, sex, a.ages)
                          return [size === null ? a.name : `${a.name} (${sizeText(d.code, size)})`]
                        })
                        const locked = people({ entries: held.reduce((n, e) => n + e.entries, 0), waiting: held.reduce((n, e) => n + e.waiting, 0) })
                        if (asking === key)
                          return (
                            <li key={d.code} className="my-1 break-inside-avoid rounded-md border border-destructive/40 p-2.5 text-[15px] text-night">
                              Remove {d.name}? Its {groups.length > 0 && 'age groups, '}rounds and times go too.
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
                        const disabled = Boolean(locked) || !canManage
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
                                disabled={disabled || !ready}
                                onChange={() => (held.length > 1 || held.some((e) => e.planned) ? setAsking(key) : change([d.code], !on))}
                                className="size-5 shrink-0 accent-sprint-deep"
                              />
                              <span className={cn('min-w-0 text-[15px] leading-snug', on ? 'font-semibold text-night' : disabled ? 'text-muted-foreground' : 'text-night')}>
                                {d.name}
                                {on && <span className="block text-[13px] font-normal text-muted-foreground">{groups.join(', ') || 'No age group yet'}</span>}
                                <EventFacts code={d.code} sex={sex} ages={null} size={null} label={null} className="text-[13px]" />
                                {locked && (
                                  <span className="flex items-center gap-1 text-[13px] font-normal text-muted-foreground">
                                    <Lock aria-hidden className="size-3 shrink-0" />
                                    {locked}
                                  </span>
                                )}
                                {held.length > 0 && held.every((e) => e.hidden) && (
                                  <span className="flex items-center gap-1 text-[13px] font-normal text-muted-foreground">
                                    <EyeOff aria-hidden className="size-3 shrink-0" />
                                    Hidden from the public
                                  </span>
                                )}
                              </span>
                            </label>
                            {on && hasRaceLabel(d.code) && (
                              <label className="mb-2 mt-1.5 grid gap-1 px-2 text-[14px] font-semibold text-night">
                                World Athletics label
                                <Select
                                  value={pickedLabel ?? held[0]?.raceLabel ?? ''}
                                  disabled={!canManage || !ready || held.length === 0}
                                  onChange={(e) => label(e.target.value)}
                                  className="font-normal"
                                >
                                  <option value="" disabled>
                                    Choose one
                                  </option>
                                  {RACE_LABELS.map((l) => (
                                    <option key={l.value} value={l.value}>
                                      {l.name}
                                    </option>
                                  ))}
                                </Select>
                                <span className="font-normal leading-snug text-muted-foreground">The grade World Athletics gave this race. Shown to athletes, for men and women alike.</span>
                              </label>
                            )}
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
  const label = `${name}, ${SEX_LABEL[e.sex]}${age ? ` ${age.name}` : ''}`
  const inIt = people(e)
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
      <span className="min-w-0">
        <span className="font-semibold text-night">{name}</span>
        <span className={cn('text-[15px]', age ? 'text-night' : 'text-muted-foreground')}>, {age?.name ?? 'no age group yet'}</span>
        {e.hidden && (
          <span className="ml-3 inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
            <EyeOff aria-hidden className="size-4 shrink-0" />
            Hidden from the public
          </span>
        )}
        <span className="block text-[15px] text-muted-foreground">{[e.rounds, inIt].filter(Boolean).join('. ')}</span>
        <EventFacts code={e.code} sex={e.sex} ages={age?.ages ?? null} size={e.size} label={e.raceLabel} missing={age !== null} className="text-[15px]" />
      </span>
      {canManage && (
        <span className="flex flex-wrap items-center gap-1">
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
    </li>
  )
}
