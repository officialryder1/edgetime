'use client'

// Checking athletes in, by event or by athlete. A tap shows at once and is kept here until the page has caught up.
import { Check, ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { checkIn, scratchNoShows } from '@/app/(app)/competitions/check-in-actions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { Flag } from '@/components/ui/flag'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { nameColor } from '@/lib/athletes'
import { byPerson, checkInState, findEntries, sortEvents, type CheckInEntry, type CheckInEvent, type CheckInFilter } from '@/lib/check-in'
import { cn } from '@/lib/utils'

const LABEL = 'grid min-w-0 gap-1.5 text-[15px] font-semibold text-night'
const STEP = 100
const VIEWS = { event: 'By event', athlete: 'By athlete' } as const

export function CheckInBoard({
  competitionId,
  events,
  entries,
  now,
  on,
  canManage,
  canCheckIn,
  anyTime,
  first,
}: {
  competitionId: string
  /** In programme order, only those with entries. */
  events: CheckInEvent[]
  entries: CheckInEntry[]
  /** When the page was made. */
  now: number
  /** Check-in counts for seeding, so who did not come can be scratched. */
  on: boolean
  canManage: boolean
  canCheckIn: boolean
  /** Managers and referees also check in outside an event's times. */
  anyTime: boolean
  /** The event to open first. */
  first: string | null
}) {
  const [view, setView] = useState<keyof typeof VIEWS>('event')
  const [filter, setFilter] = useState<CheckInFilter>({ search: '', day: '', club: '', sort: 'start' })
  const [limit, setLimit] = useState(STEP)
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    const start = first ?? (events.find((e) => checkInState(e, now) === 'open') ?? sortEvents(events, 'start')[0])?.id
    return new Set(start ? [start] : [])
  })
  // Taps saved here, by entry. The refresh right after one may have been on its way already, so a tap counts for one more.
  const [taps, setTaps] = useState<Record<string, { in: boolean; seen: number }>>({})
  const [last, setLast] = useState(entries)
  const [seen, setSeen] = useState(0)
  if (last !== entries) {
    setLast(entries)
    setSeen(seen + 1)
  }

  const list = useMemo(
    () => entries.map((e) => (taps[e.id] && seen <= taps[e.id]!.seen + 1 ? { ...e, in: taps[e.id]!.in } : e)),
    [entries, taps, seen],
  )
  const set = (change: Partial<CheckInFilter>) => {
    setFilter((f) => ({ ...f, ...change }))
    setLimit(STEP)
  }
  const days = [...new Set(sortEvents(events, 'start').flatMap((e) => e.day ?? []))]
  const clubs = useMemo(() => [...new Set(entries.flatMap((e) => e.club ?? []))].sort((a, b) => a.localeCompare(b)), [entries])
  const found = findEntries(list, events, filter)
  const narrowed = Boolean(filter.search.trim() || filter.club)
  const eventOf = new Map(events.map((e) => [e.id, e]))

  const button = (p: CheckInEntry, wide = true) => {
    const event = eventOf.get(p.eventId)!
    const state = checkInState(event, now)
    if (p.scratched) return <span className="shrink-0 text-[15px] font-semibold text-muted-foreground">Scratched</span>
    if (!canCheckIn || ((state === 'early' || state === 'closed') && !anyTime)) {
      return (
        <span className="shrink-0 text-right text-[15px] font-semibold text-night">
          {p.in ? 'Checked in' : canCheckIn && state === 'early' ? `Opens ${event.opensText}` : canCheckIn && state === 'closed' ? 'Closed' : 'Not yet'}
        </span>
      )
    }
    return (
      <CheckInButton
        competitionId={competitionId}
        entryId={p.id}
        checkedIn={p.in}
        name={wide ? p.name : `${p.name}, ${event.label}`}
        onSaved={(value) => setTaps((t) => ({ ...t, [p.id]: { in: value, seen } }))}
      />
    )
  }

  const shownEvents = sortEvents(events, filter.sort).filter((e) => (!filter.day || e.day === filter.day) && (!narrowed || found.some((p) => p.eventId === e.id)))
  const people = view === 'athlete' ? byPerson(found, events, filter.sort) : []

  return (
    <div className="mt-8">
      <div role="group" aria-label="View" className="flex flex-wrap gap-2">
        {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => {
              setView(v)
              set({ sort: v === 'event' ? 'start' : 'list' })
            }}
            className={cn(
              'min-h-11 cursor-pointer rounded-md border px-4 text-[16px] font-semibold transition-colors',
              view === v ? 'border-night bg-night text-white' : 'border-input bg-line text-night hover:bg-ice',
            )}
          >
            {VIEWS[v]}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:flex sm:items-end">
        <label className={cn(LABEL, 'col-span-2 sm:flex-[1.6]')}>
          Search
          <Input type="search" value={filter.search} onChange={(e) => set({ search: e.target.value })} placeholder="Name, bib or club" autoComplete="off" maxLength={60} />
        </label>
        {days.length > 1 && (
          <label className={cn(LABEL, 'sm:flex-1')}>
            Day
            <Select value={filter.day} onChange={(e) => set({ day: e.target.value })}>
              <option value="">All days</option>
              {days.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </label>
        )}
        {clubs.length > 0 && (
          <label className={cn(LABEL, 'sm:flex-1')}>
            Club
            <Select value={filter.club} onChange={(e) => set({ club: e.target.value })}>
              <option value="">All clubs</option>
              {clubs.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </Select>
          </label>
        )}
        <label className={cn(LABEL, 'sm:flex-1')}>
          Sort by
          <Select value={filter.sort} onChange={(e) => set({ sort: e.target.value as CheckInFilter['sort'] })}>
            {view === 'athlete' && <option value="list">Bib number</option>}
            <option value="start">Start time</option>
            <option value="close">Closing time</option>
            {view === 'event' && <option value="list">Event order</option>}
          </Select>
        </label>
      </div>

      {(view === 'event' ? shownEvents.length : people.length) === 0 ? (
        <p className="mt-6 border-t-2 border-sprint pt-6 text-muted-foreground">Nobody matches. Try fewer letters, or choose all days and clubs.</p>
      ) : view === 'event' ? (
        <ul className="mt-6 divide-y divide-border border-b border-t-2 border-b-border border-t-sprint">
          {shownEvents.map((e) => {
            const active = list.filter((p) => p.eventId === e.id && !p.scratched)
            const missing = active.filter((p) => !p.in).length
            // A search opens every event it finds someone in.
            const isOpen = narrowed || open.has(e.id)
            return (
              <li key={e.id}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    disabled={narrowed}
                    onClick={() => {
                      const next = new Set(open)
                      if (!next.delete(e.id)) next.add(e.id)
                      setOpen(next)
                    }}
                    className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 py-3 text-left hover:bg-ice/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <span className="min-w-0">
                      <span className="block text-[19px] font-bold leading-snug text-night">
                        <GenderText>{e.label}</GenderText>
                      </span>
                      <Times event={e} now={now} showDay={days.length > 1} />
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-display text-[20px] font-semibold tabular-nums text-night">
                        {active.length - missing} <span className="text-[16px] text-muted-foreground">of {active.length} in</span>
                      </span>
                      <ChevronDown aria-hidden className={cn('size-5 text-muted-foreground', isOpen && 'rotate-180', narrowed && 'invisible')} />
                    </span>
                  </button>
                </h3>
                {isOpen && (
                  <div className="pb-4">
                    {on && canManage && missing > 0 && !narrowed && (
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-3">
                        <p className="max-w-[55ch] text-[15px] text-muted-foreground">
                          {missing} {missing === 1 ? 'is' : 'are'} not checked in. When the call room closes, scratch {missing === 1 ? 'them' : 'them all'} so the start list only
                          has who is here. You can restore anyone on the Entries page.
                        </p>
                        <ConfirmAction
                          action={scratchNoShows}
                          fields={{ competition_id: competitionId, competition_event_id: e.id }}
                          label={`Scratch the ${missing} not checked in`}
                          question={`Scratch ${missing === 1 ? 'this one' : `all ${missing}`}?`}
                          confirmLabel="Yes, scratch"
                          pendingLabel="Scratching…"
                          summary={`everyone in ${e.label} who is not checked in`}
                        />
                      </div>
                    )}
                    <ul className="divide-y divide-border">
                      {byPerson(found.filter((p) => p.eventId === e.id), events, 'list').map(({ entries: [p] }) => (
                        <li key={p!.id} className="flex items-center justify-between gap-4 py-3">
                          <Person entry={p!} />
                          {button(p!)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <>
          <p className="mt-6 text-[15px] text-muted-foreground">{people.length === 1 ? '1 athlete or team' : `${people.length} athletes and teams`}</p>
          <ul className="mt-1 divide-y divide-border border-b border-t-2 border-b-border border-t-sprint">
            {people.slice(0, limit).map((p) => (
              <li key={p.id} className="grid gap-x-6 py-3 md:grid-cols-2">
                <Person entry={p.entries[0]!} />
                <ul className="divide-y divide-border/60">
                  {p.entries.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-4 py-2">
                      <span className="min-w-0">
                        <span className="block font-semibold text-night">
                          <GenderText>{eventOf.get(e.eventId)!.label}</GenderText>
                        </span>
                        <Times event={eventOf.get(e.eventId)!} now={now} showDay={days.length > 1} />
                      </span>
                      {button(e, false)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {people.length > limit && (
            <Button type="button" variant="outline" className="mt-4" onClick={() => setLimit(limit + STEP)}>
              Show more ({people.length - limit} left)
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function Times({ event: e, now, showDay }: { event: CheckInEvent; now: number; showDay: boolean }) {
  const state = checkInState(e, now)
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-muted-foreground">
      {e.startTime ? `Starts ${showDay ? `${e.day}, ` : ''}${e.startTime}` : 'No start time yet'}
      {state && (
        <span className={cn('rounded px-2 py-0.5 text-sm font-semibold text-night', state === 'open' ? 'bg-ice' : state === 'early' ? 'bg-amber/30' : 'border border-border bg-line')}>
          {state === 'early' ? `Check-in opens ${e.opensText}` : state === 'closed' ? `Check-in closed ${e.closesText}` : e.closesText ? `Check-in open until ${e.closesText}` : 'Check-in open'}
        </span>
      )}
    </span>
  )
}

function Person({ entry: p }: { entry: CheckInEntry }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="w-11 shrink-0 font-display text-[22px] font-bold tabular-nums text-night sm:w-14 sm:text-[24px]">{p.bib ?? '—'}</span>
      <Avatar src={p.photo} name={p.name} className="size-12" />
      <span className="min-w-0">
        <span className={cn('flex items-start gap-2 font-semibold leading-snug', p.scratched ? 'text-muted-foreground line-through' : 'text-night')}>
          <Flag code={p.countryCode} className="mt-1 shrink-0" />
          <span className={cn('min-w-0 break-words', nameColor(p.sex))}>{p.name}</span>
        </span>
        <span className="block break-words text-[15px] text-muted-foreground">{p.detail ?? 'No club'}</span>
      </span>
    </span>
  )
}

/** One tap checks an athlete in; tapping again undoes it. Big enough for a phone in the call room. */
function CheckInButton({ competitionId, entryId, checkedIn: on, name, onSaved }: { competitionId: string; entryId: string; checkedIn: boolean; name: string; onSaved: (value: boolean) => void }) {
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')
  const tap = async () => {
    setPending(true)
    const { message } = await checkIn(competitionId, entryId, !on).catch(() => ({ message: 'Not saved. Check your connection, then try again.' }))
    setPending(false)
    setProblem(message ?? '')
    if (!message) onSaved(!on)
  }
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={tap}
        disabled={pending}
        aria-pressed={on}
        aria-label={on ? `${name} is checked in. Tap to undo.` : `Check in ${name}`}
        className={cn(
          'inline-flex min-h-12 min-w-28 cursor-pointer items-center justify-center gap-2 rounded-md px-3 text-[16px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-70',
          on ? 'bg-sprint-deep text-white hover:bg-night' : 'border-2 border-sprint-deep bg-white text-sprint-deep hover:bg-ice',
        )}
      >
        {on && <Check aria-hidden className="size-5" />}
        {pending ? 'Saving…' : on ? 'Checked in' : 'Check in'}
      </button>
      {problem && (
        <span role="alert" className="max-w-44 text-right text-[14px] font-medium text-destructive">
          {problem}
        </span>
      )}
    </span>
  )
}
