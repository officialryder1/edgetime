'use client'

import { Check, CircleAlert, ChevronRight, EllipsisVertical, LoaderCircle, Pencil, Plus, Ruler, Search, Timer, Trash2, TriangleAlert, Users, Weight } from 'lucide-react'
import Link from 'next/link'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { removeAgeGroup, saveEvents } from '@/app/(app)/competitions/program-actions'
import { addRound, removeRound, saveAgeGroups, saveEventSize, saveHeatTime, saveRound, timeRounds, type Saved } from '@/app/(app)/competitions/schedule-actions'
import { EventFacts } from '@/components/competitions/event-facts'
import { AgeGroupForm } from '@/components/competitions/program-forms'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { AGE_GROUP_PRESETS, advanceRule, describeAgeRange, type EventSex, ROUND_LABEL, ROUND_TITLE_MAX, roundAdvances, type RoundKind, ROUNDS, SEX_LABEL, TIMINGS } from '@/lib/events'
import { type EventFactsOf, sizeNumber, sizeOf, sizeText, standardSize } from '@/lib/hurdles'
import { cn } from '@/lib/utils'

export type ScheduleRow = {
  id: string
  eventId: string
  code: string
  name: string
  title: string | null
  timing: string | null
  sex: EventSex
  ageGroupId: string | null
  facts: EventFactsOf
  age: string | null
  kind: RoundKind
  /** One event of a decathlon or heptathlon. */
  part: { number: number; name: string } | null
  /** Its overall points: added up from the events, so without a time. */
  overall: boolean
  /** The venue's date and time; both empty while the round has no time. */
  date: string
  time: string
  place: number | null
  byTime: number | null
  /** "Fri 6 Mar", for people who only look. */
  day: string
  entries: number
  waiting: number
  unit: 'Heat' | 'Group'
  heats: { id: string; number: number; time: string }[]
  problems: string[]
}
export type ScheduleAge = { id: string; name: string; range: string }

const SORTS = [
  { value: 'time', label: 'Time, earliest first' },
  { value: 'late', label: 'Time, latest first' },
  { value: 'event', label: 'Event' },
] as const
type Sort = (typeof SORTS)[number]['value']
type Asking = { row: ScheduleRow; what: 'age' | 'rule' | 'title' | 'size' | 'remove' } | { row: null; what: 'age' } | { row: null; what: 'groups' }

const CONTROL =
  'h-11 w-full min-w-0 rounded-md border border-input bg-line px-2.5 text-[16px] tabular-nums text-night @[54rem]:h-10 @[54rem]:px-2 @[54rem]:text-[15px] focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30'
/** The box stays small; the invisible edge around it makes it a 44 px touch target. */
const TICK = 'relative size-5 accent-sprint-deep before:absolute before:-inset-3 before:content-[""]'
const COLUMNS = '@[54rem]:grid-cols-[1.5rem_minmax(7rem,1fr)_5.75rem_8.25rem_8.75rem_7.75rem_5.25rem_5rem] @[54rem]:gap-x-2'
const people = (r: ScheduleRow) => `${r.entries} ${r.entries === 1 ? 'entry' : 'entries'}`
const roundText = (r: ScheduleRow) => (r.part ? `Event ${r.part.number}` : r.overall ? 'Overall' : ROUND_LABEL[r.kind])
const heading = (r: ScheduleRow) => r.title ?? r.part?.name ?? r.name
const label = (r: ScheduleRow) => `${heading(r)}, ${SEX_LABEL[r.sex]}${r.age ? `, ${r.age}` : ''}, ${r.part ? `${r.name} event ${r.part.number}` : roundText(r)}`

/**
 * The running order, edited where it is read: each round's age group, round, day, time and how many go through save by
 * themselves. Rows arrive in programme order; the board sorts them.
 */
export function ScheduleBoard({
  competitionId,
  rows,
  ages,
  firstDay,
  canManage,
  isStaff,
}: {
  competitionId: string
  rows: ScheduleRow[]
  ages: ScheduleAge[]
  firstDay: string
  canManage: boolean
  isStaff: boolean
}) {
  const [sex, setSex] = useState<EventSex | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('time')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [asking, setAsking] = useState<Asking | null>(null)
  const [note, setNote] = useState<{ tone: 'saved' | 'error'; text: string } | null>(null)
  const [saving, startSaving] = useTransition()
  // Choices jump back to what is saved when a save is refused.
  const [refused, setRefused] = useState(0)
  // While someone works in the list the rows hold still: a new time must not carry the row away from under the cursor.
  const [held, setHeld] = useState<string[] | null>(null)

  const run = (work: () => Promise<Saved>, after?: () => void) => {
    setNote(null)
    startSaving(async () => {
      const result = await work().catch(() => ({ message: 'Not saved. Check your connection, then try again.' }))
      startSaving(() => {
        setNote(result.message ? { tone: 'error', text: result.message } : { tone: 'saved', text: 'Saved' })
        if (result.message) setRefused((n) => n + 1)
        else after?.()
      })
    })
  }

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const when = (r: ScheduleRow) => (r.time ? `${r.date} ${r.time}` : null)
  const sorted =
    sort === 'event'
      ? rows
      : [...rows].sort((a, b) => {
          const [x, y] = [when(a), when(b)]
          if (!x || !y) return x === y ? 0 : x ? -1 : 1
          return sort === 'time' ? x.localeCompare(y) : y.localeCompare(x)
        })
  const place = held ? new Map(held.map((id, i) => [id, i])) : null
  const ordered = place ? [...sorted].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0) : sorted
  const shown = ordered.filter((r) => (!sex || r.sex === sex) && words.every((w) => ` ${label(r)} ${r.name}`.toLowerCase().includes(` ${w}`)))
  const tickable = shown.filter((r) => !r.overall)
  const chosen = tickable.filter((r) => picked.has(r.id))
  const genders = (['men', 'women', 'mixed'] as const).filter((s) => rows.some((r) => r.sex === s))
  const untimed = rows.filter((r) => !r.time && !r.overall).length
  const ageless = rows.filter((r) => !r.ageGroupId)
  const agelessEvents = new Set(ageless.map((r) => r.eventId)).size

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
  ) : untimed > 0 ? (
    <span className="text-muted-foreground">{untimed === 1 ? '1 round has no time yet' : `${untimed} rounds have no time yet`}</span>
  ) : null

  const pick = (ids: string[], on: boolean) => {
    const next = new Set(picked)
    for (const id of ids) if (on) next.add(id)
      else next.delete(id)
    setPicked(next)
  }

  return (
    <div className="mt-6 grid gap-6 2xl:grid-cols-[12.5rem_minmax(0,1fr)] 2xl:gap-8">
      <aside className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_14rem_auto_auto] 2xl:sticky 2xl:top-8 2xl:grid-cols-1 2xl:gap-5 2xl:self-start">
        <div role="group" aria-label="Gender" className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4 2xl:col-span-1 2xl:grid 2xl:gap-0 2xl:border-l 2xl:border-border">
          {[null, ...genders].map((s) => (
            <button
              key={s ?? 'all'}
              type="button"
              aria-pressed={s === sex}
              onClick={() => setSex(s)}
              className={cn(
                'relative flex h-11 items-center justify-between gap-2 rounded-md border px-3.5 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40 2xl:h-9 2xl:rounded-l-none 2xl:border-0 2xl:pl-4 2xl:pr-2',
                s === sex ? 'border-sprint-deep bg-ice font-semibold text-night' : 'border-border font-medium text-muted-foreground hover:bg-ice/60',
              )}
            >
              {s === sex && <span aria-hidden className="absolute inset-y-0 -left-px hidden w-[3px] bg-sprint-deep 2xl:block" />}
              {s ? <GenderText>{SEX_LABEL[s]}</GenderText> : 'Full schedule'}
              <span className="text-[13px] tabular-nums text-muted-foreground">{s ? rows.filter((r) => r.sex === s).length : rows.length}</span>
            </button>
          ))}
        </div>
        <label className="relative block">
          <span className="sr-only">Search the schedule</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="pl-9" />
        </label>
        <Select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        {canManage && (
          <Button type="button" variant="outline" onClick={() => setAsking({ row: null, what: 'groups' })}>
            <Users aria-hidden />
            Age groups
          </Button>
        )}
        {isStaff && (
          <Button asChild variant="outline">
            <Link href={`/competitions/${competitionId}/schedule/print`}>Print</Link>
          </Button>
        )}
      </aside>

      <section aria-labelledby="rounds" className="@container min-w-0">
        <div className="sticky top-[4.25rem] z-10 flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-1 bg-background py-2 lg:top-0">
          <h2 id="rounds" className="text-[22px] font-bold italic leading-tight">
            <GenderText>{sex ? SEX_LABEL[sex] : 'Full schedule'}</GenderText>
          </h2>
          <p role="status" className="max-w-[60ch] text-[15px] font-medium">
            {status}
          </p>
        </div>

        {canManage && agelessEvents > 0 && (
          <div className="mb-3 mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-amber bg-amber/10 px-4 py-3">
            <p className="max-w-[60ch] text-[15px] text-night">
              <span className="font-semibold">{agelessEvents === 1 ? '1 event has no age group yet.' : `${agelessEvents} events have no age group yet.`}</span> Until you choose, athletes of any age can enter.
            </p>
            <Button
              type="button"
              onClick={() => {
                setSex(null)
                setQuery('')
                setPicked(new Set(ageless.map((r) => r.id)))
                setAsking({ row: null, what: 'age' })
              }}
            >
              Choose age groups
            </Button>
          </div>
        )}
        {shown.length === 0 ? (
          <p className="mt-6 text-[17px] text-muted-foreground">No round matches. Clear the search or choose Full schedule.</p>
        ) : (
          <div
            className="mt-1 rounded-lg border border-border border-t-[3px] border-t-sprint bg-line"
            onFocus={() => held ?? setHeld(ordered.map((r) => r.id))}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setHeld(null)
            }}
          >
            <div className={cn('flex items-center gap-3 border-b border-border px-3 py-2 text-[14px] font-semibold text-night/75 @[54rem]:grid', !canManage && 'hidden', COLUMNS)}>
              {canManage ? (
                <input
                  type="checkbox"
                  aria-label="Tick every round shown"
                  checked={chosen.length > 0 && chosen.length === tickable.length}
                  ref={(el) => {
                    if (el) el.indeterminate = chosen.length > 0 && chosen.length < tickable.length
                  }}
                  onChange={(e) => pick(tickable.map((r) => r.id), e.target.checked)}
                  className={TICK}
                />
              ) : (
                <span />
              )}
              <span className="hidden @[54rem]:block">Event</span>
              {canManage && <span className="@[54rem]:hidden">Tick all, to set them together</span>}
              {['Age group', 'Round', 'Day', 'Time', 'Go through'].map((h) => (
                <span key={h} className="hidden @[54rem]:block">
                  {h}
                </span>
              ))}
            </div>
            <ol className="divide-y divide-border">
              {shown.map((r) => (
                <li
                  key={r.id}
                  aria-label={label(r)}
                  className={cn(
                    'grid grid-cols-[1.5rem_8.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 @[54rem]:py-2',
                    COLUMNS,
                    picked.has(r.id) && 'bg-ice/70',
                  )}
                >
                  {canManage && !r.overall ? (
                    <input
                      type="checkbox"
                      aria-label={`Tick ${label(r)}`}
                      checked={picked.has(r.id)}
                      onChange={(e) => pick([r.id], e.target.checked)}
                      className={TICK}
                    />
                  ) : (
                    <span />
                  )}
                  <div className={cn('min-w-0 @[54rem]:col-span-1', canManage ? 'col-span-2' : 'col-span-3')}>
                    {isStaff ? (
                      <Link
                        href={`/competitions/${competitionId}/${r.overall ? 'results' : 'start-lists'}?round=${r.id}`}
                        title={r.overall ? 'Open the overall points' : 'Open the start list'}
                        className="font-semibold leading-tight text-night underline-offset-4 hover:underline"
                      >
                        {heading(r)}
                      </Link>
                    ) : (
                      <span className="font-semibold leading-tight text-night">{heading(r)}</span>
                    )}
                    <span className="block text-[14px] leading-snug text-muted-foreground">
                      {(r.title || r.part) && `${r.name}, `}
                      <span className="font-semibold">
                        <GenderText>{SEX_LABEL[r.sex]}</GenderText>
                      </span>
                      {isStaff && `, ${people(r)}`}
                      {r.timing && `, ${TIMINGS.find((t) => t.value === r.timing)?.label}`}
                    </span>
                    <EventFacts {...r.facts} missing={canManage && r.age !== null} />
                  </div>
                  {canManage ? (
                    <Manage
                      row={r}
                      rows={rows}
                      firstDay={firstDay}
                      refused={refused}
                      onAsk={(what) => setAsking({ row: r, what })}
                      onTiming={(timing) => run(() => saveRound(r.id, { timing }))}
                      onKind={(kind) => run(() => saveRound(r.id, { kind }))}
                      onTime={(date, time) => run(() => timeRounds(competitionId, [r.id], date, time))}
                      onAdd={(kind) => run(() => addRound(competitionId, r.eventId, kind), () => setHeld(null))}
                    />
                  ) : (
                    <Look row={r} />
                  )}
                  {(r.heats.length > 1 || r.problems.length > 0) && (
                    <div className="col-span-3 col-start-2 grid gap-2 @[54rem]:order-last @[54rem]:col-span-7 @[54rem]:col-start-2">
                      {r.problems.map((p) => (
                        <p key={p} className="flex items-start gap-1.5 text-[15px] font-semibold text-destructive">
                          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                          {p}
                        </p>
                      ))}
                      {r.heats.length > 1 && (
                        <ul className="flex flex-wrap gap-x-5 gap-y-2">
                          {r.heats.map((h) => (
                            <li key={h.id} className="flex items-center gap-2 text-[15px] text-night">
                              {r.unit} {h.number}
                              {canManage && r.time ? (
                                <TimeField
                                  key={`${h.time}|${r.time}|${refused}`}
                                  value={h.time || r.time}
                                  label={`${label(r)}, ${r.unit.toLowerCase()} ${h.number}: start time`}
                                  onSave={(t) => run(() => saveHeatTime(r.id, h.id, t === r.time ? '' : t))}
                                />
                              ) : (
                                <span className="font-semibold tabular-nums">{h.time || r.time || 'no time yet'}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
        {canManage && (
          <p className="mt-4 max-w-[70ch] text-[15px] text-muted-foreground">
            Changes save by themselves. Press an event&apos;s name for its start list, the plus to add heats or a semi-final, and the dots for its title and other settings.
          </p>
        )}
        {chosen.length > 0 && (
          <TimeTogether
            count={chosen.length}
            firstDay={chosen.find((r) => r.time)?.date ?? firstDay}
            busy={saving}
            onAges={() => setAsking({ row: null, what: 'age' })}
            onSet={(date, time, gap) => run(() => timeRounds(competitionId, chosen.map((r) => r.id), date, time, gap), () => setPicked(new Set()))}
            onCancel={() => setPicked(new Set())}
          />
        )}
      </section>

      {asking && (
        <Modal onClose={() => setAsking(null)}>
          {(close) => {
            const save = (work: () => Promise<Saved>) => {
              close()
              run(work, () => setHeld(null))
            }
            if (asking.what === 'age')
              return (
                <AgeGroups
                  row={asking.row}
                  count={new Set(chosen.map((r) => `${r.code}|${r.sex}`)).size}
                  rows={rows}
                  ages={ages}
                  onClose={close}
                  onManage={() => setAsking({ row: null, what: 'groups' })}
                  onSave={(ids, presets) => save(() => saveAgeGroups(competitionId, asking.row?.eventId ?? [...new Set(chosen.map((r) => r.eventId))], ids, presets))}
                />
              )
            if (asking.what === 'groups')
              return <MeetAges competitionId={competitionId} ages={ages} rows={rows} status={note?.tone === 'error' ? status : null} onRemove={(id) => run(() => removeAgeGroup(competitionId, id))} onClose={close} />
            const { row, what } = asking
            if (what === 'rule') return <Rule row={row} onClose={close} onSave={(place, byTime) => save(() => saveRound(row.id, { place, byTime }))} />
            if (what === 'title') return <Title row={row} onClose={close} onSave={(title) => save(() => saveRound(row.id, { title }))} />
            if (what === 'size') return <Size row={row} onClose={close} onSave={(value) => save(() => saveEventSize(row.eventId, value))} />
            return (
              <Remove
                row={row}
                onClose={close}
                onSave={() =>
                  save(() =>
                    row.kind === 'final' ? saveEvents(competitionId, [{ code: row.code, sex: row.sex, ageGroupId: row.ageGroupId, on: false }]) : removeRound(row.id),
                  )
                }
              />
            )
          }}
        </Modal>
      )}
    </div>
  )
}

/** A row for people who may look but not change. */
function Look({ row: r }: { row: ScheduleRow }) {
  const rule = advanceRule(r.place, r.byTime)
  return (
    <>
      <span className="col-start-2 text-[15px] text-night @[54rem]:col-start-auto">{r.age ?? 'Any age'}</span>
      <span className="col-span-2 text-[15px] text-night @[54rem]:col-span-1">{roundText(r)}</span>
      <span className="col-start-2 text-[15px] text-night @[54rem]:col-start-auto">{r.overall ? 'Added up' : r.day || 'No time yet'}</span>
      <span className="col-span-2 text-[16px] font-semibold tabular-nums text-night @[54rem]:col-span-1">{r.time}</span>
      <span className="col-start-2 text-[15px] font-semibold tabular-nums text-sprint-deep @[54rem]:col-start-auto">{rule}</span>
    </>
  )
}

function Manage({
  row: r,
  rows,
  firstDay,
  refused,
  onAsk,
  onTiming,
  onKind,
  onTime,
  onAdd,
}: {
  row: ScheduleRow
  rows: ScheduleRow[]
  firstDay: string
  refused: number
  onAsk: (what: 'age' | 'rule' | 'title' | 'size' | 'remove') => void
  onTiming: (timing: string) => void
  onKind: (kind: string) => void
  onTime: (date: string, time: string) => void
  onAdd: (kind: RoundKind) => void
}) {
  const taken = new Set(rows.filter((x) => x.eventId === r.eventId).map((x) => x.kind))
  const free = ROUNDS.filter((k) => !k.old && !taken.has(k.value))
  const rule = advanceRule(r.place, r.byTime)
  const size = sizeOf(r.code)
  const item = 'flex min-h-11 cursor-default select-none items-center gap-3 rounded-sm px-3 text-[15px] text-night outline-none data-[highlighted]:bg-ice'
  const menu = 'z-40 min-w-48 rounded-md border border-border bg-line p-1 shadow-[0_18px_40px_-20px_rgba(12,30,48,.6)]'
  const icon = 'grid size-11 place-items-center rounded-md text-night hover:bg-ice focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 @[54rem]:size-9'
  return (
    <>
      {/* On phones the actions sit beside the name; in the wide list they come last. */}
      <div className="flex justify-end @[54rem]:order-last">
        {free.length > 0 && !r.part && !r.overall && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger aria-label={`Add a round to ${r.name}, ${SEX_LABEL[r.sex]}${r.age ? ` ${r.age}` : ''}`} title="Add a round" className={cn(icon, 'text-sprint-deep')}>
              <Plus aria-hidden className="size-5" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" className={menu}>
                <DropdownMenu.Label className="px-3 py-1.5 text-[14px] text-muted-foreground">Add to this event</DropdownMenu.Label>
                {free.map((k) => (
                  <DropdownMenu.Item key={k.value} className={item} onSelect={() => onAdd(k.value)}>
                    {k.label}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger aria-label={`More for ${label(r)}`} title="More" className={icon}>
            <EllipsisVertical aria-hidden className="size-5" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" className={menu}>
              <DropdownMenu.Item className={item} onSelect={() => onAsk('age')}>
                <Users aria-hidden className="size-4" /> Change age group
              </DropdownMenu.Item>
              <DropdownMenu.Item className={item} onSelect={() => onAsk('title')}>
                <Pencil aria-hidden className="size-4" /> Change title
              </DropdownMenu.Item>
              {size && (
                <DropdownMenu.Item className={item} onSelect={() => onAsk('size')}>
                  {size.label === 'Hurdles' ? <Ruler aria-hidden className="size-4" /> : <Weight aria-hidden className="size-4" />}
                  {size.label === 'Hurdles' ? 'Change hurdle height' : 'Change weight'}
                </DropdownMenu.Item>
              )}
              {r.unit === 'Heat' && (
                <DropdownMenu.Sub>
                  <DropdownMenu.SubTrigger className={cn(item, 'data-[state=open]:bg-ice')}>
                    <Timer aria-hidden className="size-4" /> Timing
                    <ChevronRight aria-hidden className="ml-auto size-4" />
                  </DropdownMenu.SubTrigger>
                  <DropdownMenu.Portal>
                    {/* A phone has no room for two menus side by side, so there this one lies over the first. */}
                    <DropdownMenu.SubContent collisionPadding={8} className={cn(menu, 'max-sm:translate-x-12')}>
                      <DropdownMenu.RadioGroup value={r.timing ?? ''} onValueChange={onTiming}>
                        {TIMINGS.map((t) => (
                          <DropdownMenu.RadioItem key={t.value} value={t.value} className={item}>
                            <span className="grid size-4 place-items-center">
                              <DropdownMenu.ItemIndicator>
                                <Check aria-hidden className="size-4 text-sprint-deep" />
                              </DropdownMenu.ItemIndicator>
                            </span>
                            <span className="py-1.5 leading-tight">
                              {t.label}
                              <span className="block text-[13px] text-muted-foreground">{t.hint}</span>
                            </span>
                          </DropdownMenu.RadioItem>
                        ))}
                      </DropdownMenu.RadioGroup>
                    </DropdownMenu.SubContent>
                  </DropdownMenu.Portal>
                </DropdownMenu.Sub>
              )}
              {!r.part && (
                <DropdownMenu.Item className={cn(item, 'text-destructive')} onSelect={() => onAsk('remove')}>
                  <Trash2 aria-hidden className="size-4" /> {r.kind === 'final' ? 'Remove event' : 'Remove round'}
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <button
        type="button"
        onClick={() => onAsk('age')}
        aria-label={`Age group of ${label(r)}: ${r.age ?? 'none'}. Change`}
        className={cn(CONTROL, 'col-start-2 truncate text-left font-medium hover:border-sprint-deep @[54rem]:col-start-auto', !r.age && 'border-amber bg-amber/10 font-semibold')}
      >
        {r.age ?? 'Set age'}
      </button>
      <div className="col-span-2 min-w-0 @[54rem]:col-span-1">
        {r.kind === 'final' || r.part ? (
          <span className="flex h-11 items-center px-2.5 text-[16px] font-medium text-night @[54rem]:h-10 @[54rem]:px-2 @[54rem]:text-[15px]">{roundText(r)}</span>
        ) : (
          <Select
            key={`${r.kind}|${refused}`}
            aria-label={`Round of ${label(r)}`}
            defaultValue={r.kind}
            onChange={(e) => onKind(e.target.value)}
            className="pl-2.5 pr-8 @[54rem]:h-10 @[54rem]:pl-2 @[54rem]:text-[15px]"
          >
            {ROUNDS.filter((k) => k.value === r.kind || (!k.old && !taken.has(k.value))).map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </Select>
        )}
      </div>
      {r.overall ? (
        <span className="col-span-3 col-start-2 text-[15px] leading-snug text-muted-foreground @[54rem]:col-span-2 @[54rem]:col-start-auto">Each event has its own time. Its points are added here when its result is in.</span>
      ) : (
        <DayAndTime date={r.date} time={r.time} firstDay={firstDay} label={label(r)} onSave={onTime} />
      )}
      <div className="col-span-3 col-start-2 @[54rem]:col-span-1 @[54rem]:col-start-auto">
        {roundAdvances(r.kind) && (
          <button
            type="button"
            onClick={() => onAsk('rule')}
            aria-label={`How many go through from ${label(r)}: ${rule ?? 'not set'}. Change`}
            className="flex min-h-11 items-center rounded-md text-left text-[15px] font-semibold tabular-nums leading-tight text-sprint-deep underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 @[54rem]:min-h-10"
          >
            {rule ?? 'Set rules'}
          </button>
        )}
      </div>
    </>
  )
}

/** Saves a moment after the last change, or on leaving the field. A day alone is kept on screen until there is a time. */
function DayAndTime({ date, time, firstDay, label, onSave }: { date: string; time: string; firstDay: string; label: string; onSave: (date: string, time: string) => void }) {
  const saved = `${date}|${time}`
  const [draft, setDraft] = useState({ date: date || firstDay, time })
  // What was last sent, or last came from the page: a refresh that only confirms it leaves the fields alone.
  const [known, setKnown] = useState(saved)
  const [seen, setSeen] = useState(saved)
  if (seen !== saved) {
    setSeen(saved)
    if (saved !== known) {
      setKnown(saved)
      setDraft({ date: date || firstDay, time })
    }
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const timeField = useRef<HTMLInputElement>(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const save = (next: { date: string; time: string }) => {
    clearTimeout(timer.current)
    // A time that is half typed, or a year still being typed.
    if (timeField.current?.validity.badInput || (next.time && !/^[12]\d{3}-/.test(next.date))) return
    const value = next.time ? `${next.date}|${next.time}` : '|'
    if (value === known) return
    setKnown(value)
    onSave(next.time ? next.date : '', next.time)
  }
  const change = (next: { date: string; time: string }) => {
    setDraft(next)
    clearTimeout(timer.current)
    if (next.time) timer.current = setTimeout(() => save(next), 1200)
  }
  return (
    <>
      <input
        type="date"
        name="date"
        aria-label={`${label}: day`}
        value={draft.date}
        onChange={(e) => change({ ...draft, date: e.target.value })}
        onBlur={() => save(draft)}
        className={cn(CONTROL, 'col-start-2 @[54rem]:col-start-auto', !draft.time && 'text-muted-foreground')}
      />
      <input
        ref={timeField}
        type="time"
        name="time"
        aria-label={`${label}: time`}
        value={draft.time}
        onChange={(e) => change({ ...draft, time: e.target.value })}
        onBlur={() => save(draft)}
        className={cn(CONTROL, 'col-span-2 font-semibold @[54rem]:col-span-1')}
      />
    </>
  )
}

function TimeField({ value, label, onSave }: { value: string; label: string; onSave: (time: string) => void }) {
  return (
    <input
      type="time"
      aria-label={label}
      defaultValue={value}
      onBlur={(e) => {
        if (!e.target.validity.badInput && e.target.value !== value) onSave(e.target.value)
      }}
      className={cn(CONTROL, 'w-[7.75rem]')}
    />
  )
}

/** For several ticked rounds: their age groups, and one start or one after another. Pinned to the bottom, so ticking never moves the rows. */
function TimeTogether({ count, firstDay, busy, onAges, onSet, onCancel }: { count: number; firstDay: string; busy: boolean; onAges: () => void; onSet: (date: string, time: string, gap: number) => void; onCancel: () => void }) {
  return (
    <form
      aria-label="Change the ticked rounds together"
      className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-sprint/40 bg-ice p-4 shadow-lg"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        onSet(String(form.get('day')), String(form.get('start')), Number(form.get('gap') || 0))
      }}
    >
      <div className="flex w-full flex-wrap items-center gap-x-5 gap-y-2">
        <p className="text-[16px] font-semibold text-night">{count === 1 ? '1 round ticked' : `${count} rounds ticked`}</p>
        <Button type="button" variant="outline" disabled={busy} onClick={onAges}>
          <Users aria-hidden />
          Add age groups
        </Button>
      </div>
      <label className="grid gap-1 text-[14px] font-semibold text-night">
        Day
        <input type="date" name="day" required defaultValue={firstDay} className={cn(CONTROL, 'w-40')} />
      </label>
      <label className="grid gap-1 text-[14px] font-semibold text-night">
        First start
        <input type="time" name="start" required className={cn(CONTROL, 'w-32')} />
      </label>
      {count > 1 && (
        <label className="grid gap-1 text-[14px] font-semibold text-night">
          Minutes between
          <input type="number" name="gap" min={0} max={600} step={1} defaultValue={0} inputMode="numeric" className={cn(CONTROL, 'w-32')} />
        </label>
      )}
      <Button type="submit" disabled={busy}>
        Set times
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => onSet('', '', 0)}>
        Clear times
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Untick
      </Button>
    </form>
  )
}

// ---------------------------------------------------------------- the pop-ups

function Heading({ title, row }: { title: string; row: ScheduleRow }) {
  return (
    <>
      <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
        {title}
      </h2>
      <p className="mt-1 text-[15px] font-semibold text-night/80">
        <GenderText>{label(row)}</GenderText>
      </p>
    </>
  )
}

function Buttons({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <Button type="button" variant="outline" onClick={onClose}>
        Cancel
      </Button>
      {children}
    </div>
  )
}

/** The meet's own list of age groups. */
function MeetAges({
  competitionId,
  ages,
  rows,
  status,
  onRemove,
  onClose,
}: {
  competitionId: string
  ages: ScheduleAge[]
  rows: ScheduleRow[]
  status: ReactNode
  onRemove: (id: string) => void
  onClose: () => void
}) {
  // Starts the form afresh, so it does not go on saying "Added U16" once U16 is removed.
  const [removed, setRemoved] = useState(0)
  return (
    <>
      <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
        Age groups of this meet
      </h2>
      {ages.length === 0 && <p className="mt-3 text-[15px] text-muted-foreground">None yet. Add the ones your meet has, for example Senior or U18.</p>}
      <ul className="mt-3 divide-y divide-border">
        {ages.map((a) => {
          const events = new Set(rows.filter((r) => r.ageGroupId === a.id).map((r) => r.eventId)).size
          return (
            <li key={a.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 py-1.5">
              <span>
                <span className="font-semibold">{a.name}</span>
                <span className="ml-3 text-[15px] text-muted-foreground">{a.range}</span>
              </span>
              {events > 0 ? (
                <span className="text-[14px] text-muted-foreground">{events === 1 ? '1 event' : `${events} events`}</span>
              ) : (
                <ConfirmAction action={() => (setRemoved(removed + 1), onRemove(a.id))} fields={{}} label="Remove" question="Remove?" confirmLabel="Yes, remove" pendingLabel="Removing…" summary={`age group ${a.name}`} />
              )}
            </li>
          )
        })}
      </ul>
      <p role="status" className="my-3 text-[15px] font-medium">
        {status}
      </p>
      <AgeGroupForm key={removed} competitionId={competitionId} taken={ages.map((a) => a.name)} />
      <div className="mt-6 flex justify-end">
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </>
  )
}

/** One event's age groups; without a row, age groups to add to the `count` events that are ticked. */
function AgeGroups({
  row,
  count,
  rows,
  ages,
  onClose,
  onManage,
  onSave,
}: {
  row: ScheduleRow | null
  count: number
  rows: ScheduleRow[]
  ages: ScheduleAge[]
  onClose: () => void
  onManage: () => void
  onSave: (ids: string[], presets: string[]) => void
}) {
  // The same event and gender, once per age group.
  const siblings = new Map(rows.filter((r) => r.code === row?.code && r.sex === row.sex && r.ageGroupId).map((r) => [r.ageGroupId!, r]))
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set(siblings.keys()))
  const extra = AGE_GROUP_PRESETS.filter((p) => !ages.some((a) => a.name === p.name))
  const [presets, setPresets] = useState<ReadonlySet<string>>(new Set())
  const flip = (set: ReadonlySet<string>, key: string) => {
    const next = new Set(set)
    if (!next.delete(key)) next.add(key)
    return next
  }
  const added = [...ages.filter((a) => ticked.has(a.id) && !siblings.has(a.id)).map((a) => a.name), ...presets]
  const same = added.length === 0 && [...siblings.keys()].every((id) => ticked.has(id))
  const moves = row && added.length > 0 && (!row.ageGroupId || !ticked.has(row.ageGroupId))
  const box = 'flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 text-[16px]'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave([...ticked], [...presets])
      }}
    >
      {row ? (
        <Heading title="Age groups" row={row} />
      ) : (
        <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
          Age groups for {count === 1 ? '1 event' : `${count} events`}
        </h2>
      )}
      <p className="mt-3 text-[15px] text-muted-foreground">Tick every age group {row || count === 1 ? 'this event is' : 'these events are'} for. Each one gets its own event, with its own start list, results and medals.</p>
      <ul className="mt-3 grid sm:grid-cols-2">
        {ages.map((a) => {
          const own = siblings.get(a.id)
          // Another age group's entries cannot go anywhere, so its box stays ticked.
          const locked = own && own.eventId !== row?.eventId && own.entries + own.waiting > 0
          return (
            <li key={a.id}>
              <label className={cn(box, ticked.has(a.id) && 'bg-ice', !locked && 'cursor-pointer hover:bg-ice/60')}>
                <input type="checkbox" checked={ticked.has(a.id)} disabled={locked} onChange={() => setTicked(flip(ticked, a.id))} className="size-5 shrink-0 accent-sprint-deep" />
                <span>
                  <span className="font-semibold">{a.name}</span>
                  <span className="block text-[14px] text-muted-foreground">{own && own.entries > 0 ? `${people(own)}${locked ? ', so it stays' : ''}` : a.range}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      {extra.length > 0 && (
        <fieldset className="mt-4 border-t border-border pt-3">
          <legend className="float-left text-[15px] font-semibold">Not in this meet yet</legend>
          <ul className="clear-both grid sm:grid-cols-2">
            {extra.map((p) => (
              <li key={p.name}>
                <label className={cn(box, 'cursor-pointer hover:bg-ice/60', presets.has(p.name) && 'bg-ice')}>
                  <input type="checkbox" checked={presets.has(p.name)} onChange={() => setPresets(flip(presets, p.name))} className="size-5 shrink-0 accent-sprint-deep" />
                  <span>
                    <span className="font-semibold">{p.name}</span>
                    <span className="block text-[14px] text-muted-foreground">{describeAgeRange(p.minAge, p.maxAge)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <Button type="button" variant="ghost" className="mt-2" onClick={onManage}>
        <Plus aria-hidden />
        Add an age group of your own
      </Button>
      <p role="status" className="mt-3 text-[15px] font-medium text-night">
        {ticked.size + presets.size === 0
          ? 'Tick at least one age group.'
          : !row
            ? 'Age groups they already have stay.'
          : moves
            ? `This event moves to ${added[0]} with its ${row.entries ? `${people(row)}, ` : ''}rounds and times. Everyone entered must fit that age group.${added.length > 1 ? ` ${added.slice(1).join(', ')} start empty.` : ''}`
            : added.length > 0
              ? `${added.join(', ')} ${added.length === 1 ? 'gets' : 'get'} the same rounds. Set the times afterwards.`
              : same
                ? ''
                : 'Unticked age groups lose this event, with its rounds and times.'}
      </p>
      <Buttons onClose={onClose}>
        <Button type="submit" disabled={same || ticked.size + presets.size === 0}>
          Save age groups
        </Button>
      </Buttons>
    </form>
  )
}

function Rule({ row, onClose, onSave }: { row: ScheduleRow; onClose: () => void; onSave: (place: string, byTime: string) => void }) {
  const unit = row.unit.toLowerCase()
  const field = (name: string, title: string, hint: string, value: number | null) => (
    <label className="grid gap-1.5">
      <span className="text-[15px] font-semibold">{title}</span>
      <Input type="number" name={name} min={1} max={99} step={1} inputMode="numeric" defaultValue={value ?? ''} />
      <span className="text-[14px] text-muted-foreground">{hint}</span>
    </label>
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        onSave(String(form.get('place')), String(form.get('byTime')))
      }}
    >
      <Heading title="Who goes through" row={row} />
      <div className="mt-5 grid gap-5">
        {field('place', `First places in each ${unit} (Q)`, `For example 3: the first three of every ${unit} go to the next round.`, row.place)}
        {row.unit === 'Heat'
          ? field('byTime', 'Fastest of the others (q)', 'For example 2: the two fastest who did not finish in those places go too. Leave the first box empty to go by time alone, as in swimming.', row.byTime)
          : field('byTime', 'Best of the others (q)', 'For example 2: the two best marks outside those places go too.', row.byTime)}
      </div>
      <Buttons onClose={onClose}>
        <Button type="submit">Save rules</Button>
      </Buttons>
    </form>
  )
}

function Title({ row, onClose, onSave }: { row: ScheduleRow; onClose: () => void; onSave: (title: string) => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave(String(new FormData(e.currentTarget).get('title')))
      }}
    >
      <Heading title="Change title" row={row} />
      <label className="mt-5 grid gap-1.5">
        <span className="text-[15px] font-semibold">Title of this round</span>
        <Input name="title" maxLength={ROUND_TITLE_MAX} defaultValue={row.title ?? ''} placeholder={row.name} autoComplete="off" />
        <span className="text-[14px] text-muted-foreground">
          Shown instead of “{row.name}” on the schedule, start lists and results. Leave it empty for the normal name.
        </span>
      </label>
      <Buttons onClose={onClose}>
        <Button type="submit">Save title</Button>
      </Buttons>
    </form>
  )
}

function Size({ row, onClose, onSave }: { row: ScheduleRow; onClose: () => void; onSave: (value: string) => void }) {
  const { label, unit } = sizeOf(row.code)!
  const word = label === 'Hurdles' ? 'height' : 'weight'
  const standard = standardSize(row.code, row.sex, row.facts.ages)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave(String(new FormData(e.currentTarget).get('size')))
      }}
    >
      <Heading title={label === 'Hurdles' ? 'Change hurdle height' : 'Change weight'} row={row} />
      <label className="mt-5 grid gap-1.5">
        <span className="text-[15px] font-semibold">
          {label === 'Hurdles' ? 'Hurdle height' : 'Weight'} in {{ cm: 'centimetres (cm)', kg: 'kilograms (kg)', g: 'grams (g)' }[unit]}
        </span>
        <Input
          name="size"
          inputMode="decimal"
          autoComplete="off"
          maxLength={6}
          defaultValue={row.facts.size === null ? '' : sizeNumber(row.code, row.facts.size)}
          placeholder={standard === null ? '' : sizeNumber(row.code, standard)}
        />
        <span className="text-[14px] text-muted-foreground">
          {standard !== null
            ? `Leave it empty for the standard ${word}, ${sizeText(row.code, standard)}.`
            : row.age === null
              ? `Leave it empty to use the standard ${word} once this event has an age group.`
              : `There is no standard ${word} for this one. Leave it empty to show none.`}
        </span>
      </label>
      <Buttons onClose={onClose}>
        <Button type="submit">Save {word}</Button>
      </Buttons>
    </form>
  )
}

function Remove({ row, onClose, onSave }: { row: ScheduleRow; onClose: () => void; onSave: () => void }) {
  const final = row.kind === 'final'
  const busy = final && row.entries + row.waiting > 0
  return (
    <>
      <Heading title={final ? 'Remove this event?' : 'Remove this round?'} row={row} />
      <p className="mt-4 text-[16px]">
        {busy
          ? 'People are entered in this event or have asked to enter, so it can’t be removed here. Take them out on the Entries page first.'
          : final
            ? 'The event leaves the meet, with all its rounds and times.'
            : row.heats.length > 0
              ? 'Its start list goes too. The athletes stay entered in the event.'
              : 'Its time goes too. The athletes stay entered in the event.'}
      </p>
      <Buttons onClose={onClose}>
        {!busy && (
          <Button type="button" className="bg-destructive hover:bg-destructive/85" onClick={onSave}>
            {final ? 'Remove event' : 'Remove round'}
          </Button>
        )}
      </Buttons>
    </>
  )
}
