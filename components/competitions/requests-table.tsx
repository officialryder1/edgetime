'use client'

// Every request to enter in one table: search, filters, and ticking several to accept or decline together.
import { Download } from 'lucide-react'
import { useMemo, useState, useTransition } from 'react'
import { decideRequests } from '@/app/(app)/competitions/request-actions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { GenderText } from '@/components/ui/gender-text'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { nameColor } from '@/lib/athletes'
import { filterRequests, REQUEST_SORTS, REQUEST_STATUS, requestsCsv, type RequestFilter, type RequestRow, type RequestStatus } from '@/lib/requests'
import { cn } from '@/lib/utils'

const START: RequestFilter = { search: '', status: '', event: '', club: '', standard: '', sort: 'first' }
const STEP = 200
const COLUMNS = '@[56rem]:grid-cols-[2rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1fr)]'
const LABEL = 'grid min-w-0 gap-1.5 text-[15px] font-semibold text-night'
const TICK = 'size-5 shrink-0 accent-sprint-deep'

/** `fileName`: for the list as a spreadsheet, which only EdgeTime admins may take; null for everyone else. */
export function RequestsTable({ competitionId, rows, hasStandard, fileName }: { competitionId: string; rows: RequestRow[]; hasStandard: boolean; fileName: string | null }) {
  const [filter, setFilter] = useState(START)
  const [ticks, setTicks] = useState<ReadonlySet<string>>(new Set())
  const [limit, setLimit] = useState(STEP)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [busy, start] = useTransition()

  const set = (change: Partial<RequestFilter>) => {
    setFilter((f) => ({ ...f, ...change }))
    setLimit(STEP)
    setDeclining(false)
  }
  const list = useMemo(() => filterRequests(rows, filter), [rows, filter])
  // The counts on the status buttons follow the other filters.
  const counts = useMemo(() => {
    const n = { '': 0, pending: 0, accepted: 0, declined: 0 }
    for (const r of filterRequests(rows, { ...filter, status: '' })) {
      n[r.status]++
      n['']++
    }
    return n
  }, [rows, filter])
  const events = useMemo(() => [...new Map(rows.map((r) => [r.eventId, r.event]))], [rows])
  const clubs = useMemo(() => [...new Set(rows.flatMap((r) => r.club ?? []))].sort((a, b) => a.localeCompare(b)), [rows])
  const waiting = list.filter((r) => r.status === 'pending')
  // Only what the filters show can be decided, never a ticked row out of sight.
  const ticked = waiting.filter((r) => ticks.has(r.id))
  const below = ticked.filter((r) => r.below).length
  const filtered = Boolean(filter.search || filter.status || filter.event || filter.club || filter.standard)

  const flip = (id: string) => {
    const next = new Set(ticks)
    if (!next.delete(id)) next.add(id)
    setTicks(next)
    setResult(null)
    setDeclining(false)
  }
  const decide = (accept: boolean) =>
    start(async () => {
      const answer = await decideRequests(
        competitionId,
        ticked.map((r) => r.id),
        accept,
        reason,
      ).catch(() => ({ ok: false, message: 'EdgeTime could not be reached. Check your connection, reload the page and look at what was saved.' }))
      // A transition of its own (React needs that after an await), so the message and the changed rows show together.
      start(() => {
        setResult(answer)
        setDeclining(false)
        setReason('')
        setTicks(new Set())
      })
    })
  const download = (name: string) => {
    const url = URL.createObjectURL(new Blob([requestsCsv(list)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <div className="@container mt-8">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {(['', 'pending', 'accepted', 'declined'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={filter.status === s}
            onClick={() => set({ status: s })}
            className={cn(
              'min-h-11 cursor-pointer rounded-md border px-4 text-[16px] font-semibold transition-colors',
              filter.status === s ? 'border-night bg-night text-white' : 'border-input bg-line text-night hover:bg-ice',
            )}
          >
            {s ? REQUEST_STATUS[s] : 'All'} <span className="ml-1 font-normal tabular-nums">{counts[s]}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 @[34rem]:grid-cols-2 @[56rem]:flex @[56rem]:items-end">
        <label className={cn(LABEL, '@[34rem]:col-span-2 @[56rem]:flex-[1.6]')}>
          Search
          <Input type="search" value={filter.search} onChange={(e) => set({ search: e.target.value })} placeholder="Name, club or runner" autoComplete="off" />
        </label>
        <label className={cn(LABEL, '@[56rem]:flex-1')}>
          Event
          <Select value={filter.event} onChange={(e) => set({ event: e.target.value })}>
            <option value="">All events</option>
            {events.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        {clubs.length > 0 && (
          <label className={cn(LABEL, '@[56rem]:flex-1')}>
            Club
            <Select value={filter.club} onChange={(e) => set({ club: e.target.value })}>
              <option value="">All clubs</option>
              {clubs.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </Select>
          </label>
        )}
        {hasStandard && (
          <label className={cn(LABEL, '@[56rem]:flex-1')}>
            Entry standard
            <Select value={filter.standard} onChange={(e) => set({ standard: e.target.value as RequestFilter['standard'] })}>
              <option value="">Any</option>
              <option value="met">Met, or none set</option>
              <option value="below">Below, or no best</option>
            </Select>
          </label>
        )}
        <label className={cn(LABEL, '@[56rem]:w-36')}>
          Sort by
          <Select value={filter.sort} onChange={(e) => set({ sort: e.target.value as RequestFilter['sort'] })}>
            {Object.entries(REQUEST_SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <div className="mt-5 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-1">
        {waiting.length > 0 ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-semibold text-night">
            <input
              type="checkbox"
              checked={ticked.length === waiting.length}
              disabled={busy}
              onChange={() => {
                setTicks(ticked.length === waiting.length ? new Set() : new Set(waiting.map((r) => r.id)))
                setDeclining(false)
                setResult(null)
              }}
              className={TICK}
            />
            {waiting.length === 1 ? 'Tick the one waiting' : `Tick all ${waiting.length} waiting`}
          </label>
        ) : (
          <span className="text-[15px] text-muted-foreground">{list.length === 1 ? '1 request' : `${list.length} requests`}</span>
        )}
        <span className="flex flex-wrap items-center gap-x-2">
          {filtered && (
            <Button type="button" variant="ghost" onClick={() => set({ ...START, sort: filter.sort })}>
              Clear filters
            </Button>
          )}
          {fileName && (
            <Button type="button" variant="outline" disabled={list.length === 0} onClick={() => download(fileName)}>
              <Download aria-hidden />
              Download list (CSV)
            </Button>
          )}
        </span>
      </div>

      {list.length === 0 ? (
        <p className="mt-2 border-t-2 border-sprint pt-6 text-muted-foreground">No request matches. Try fewer letters, or clear the filters.</p>
      ) : (
        <>
          <div aria-hidden className={cn('mt-2 hidden gap-x-4 border-b-2 border-sprint pb-2 text-[14px] font-semibold text-night/75 @[56rem]:grid', COLUMNS)}>
            <span />
            <span>Athlete or team</span>
            <span>Event</span>
            <span>Marks</span>
            <span>Status</span>
          </div>
          <ul className="mt-2 divide-y divide-border border-y border-border @[56rem]:mt-0 @[56rem]:border-t-0">
            {list.slice(0, limit).map((r) => (
              <Row key={r.id} row={r} ticked={ticks.has(r.id)} busy={busy} onTick={() => flip(r.id)} />
            ))}
          </ul>
          {list.length > limit && (
            <Button type="button" variant="outline" className="mt-4" onClick={() => setLimit(limit + STEP)}>
              Show more ({list.length - limit} left)
            </Button>
          )}
        </>
      )}

      {ticked.length > 0 && (
        <form
          aria-label="Decide the ticked requests"
          className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-sprint/40 bg-ice p-4 shadow-lg"
          onSubmit={(e) => {
            e.preventDefault()
            if (declining) decide(false)
          }}
        >
          <p className="w-full text-[16px] font-semibold text-night">
            {ticked.length === 1 ? '1 request ticked' : `${ticked.length} requests ticked`}
            {below > 0 && !declining && <span className="block text-[15px] font-normal">{below === 1 ? '1 of them does' : `${below} of them do`} not show that the entry standard is met.</span>}
          </p>
          {declining ? (
            <>
              <label className={cn(LABEL, 'min-w-0 flex-[1_1_16rem]')}>
                Reason, shown to the athlete (optional)
                <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} disabled={busy} autoFocus />
              </label>
              <Button type="submit" disabled={busy} className="bg-destructive hover:bg-destructive/85">
                {busy ? 'Declining…' : `Decline ${ticked.length}`}
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setDeclining(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button type="button" disabled={busy} onClick={() => decide(true)}>
                {busy ? 'Accepting…' : `Accept ${ticked.length}`}
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setDeclining(true)}>
                Decline…
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setTicks(new Set())}>
                Untick
              </Button>
            </>
          )}
        </form>
      )}

      {/* Down here like the buttons just pressed, so it is on screen wherever the list is scrolled to. */}
      <div role="status" className="sticky bottom-3 z-10">
        {result && ticked.length === 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-background shadow-lg">
            <div className="min-w-0 flex-1">
              <FormMessage tone={result.ok ? 'success' : 'error'}>{result.message}</FormMessage>
            </div>
            <Button type="button" variant="ghost" onClick={() => setResult(null)}>
              Close
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

const STATUS_LOOK: Record<RequestStatus, string> = { pending: 'bg-amber/30', accepted: 'bg-ice', declined: 'border border-border bg-line' }

function Row({ row: r, ticked, busy, onTick }: { row: RequestRow; ticked: boolean; busy: boolean; onTick: () => void }) {
  const waiting = r.status === 'pending'
  const marks = [r.pb && `PB ${r.pb}`, r.sb && `SB ${r.sb}`, r.seed && `Seed ${r.seed}`].filter(Boolean).join(', ')
  const Box = waiting ? 'label' : 'div'
  return (
    <li>
      <Box className={cn('grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-4 gap-y-1.5 py-3 text-[15px]', COLUMNS, waiting && 'cursor-pointer hover:bg-ice/50', ticked && waiting && 'bg-ice')}>
        <span className="flex min-h-8 items-center justify-center">
          {waiting && <input type="checkbox" checked={ticked} disabled={busy} onChange={onTick} aria-label={`Tick ${r.name}, ${r.event}`} className={TICK} />}
        </span>
        <span className="flex min-w-0 items-start gap-3">
          <Avatar src={r.photo} name={r.name} className="size-8 text-[13px]" />
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-[16px] font-semibold text-night">
              {r.runners.length === 0 && <Flag code={r.countryCode} />}
              <span className={cn('min-w-0 break-words', nameColor(r.sex))}>{r.name}</span>
            </span>
            <span className="block text-muted-foreground">
              {[r.born && `Born ${r.born}`, r.club, r.byCoach && 'asked by their coach', r.team && `for ${r.team}`].filter(Boolean).join(', ')}
            </span>
            {r.runners.length > 0 && (
              <span className="block">
                {r.runners.map((x, i) => (
                  <span key={i}>
                    {i > 0 && ', '}
                    {i > 3 && 'reserve '}
                    <span className={nameColor(x.sex)}>{x.name}</span>
                  </span>
                ))}
              </span>
            )}
          </span>
        </span>
        <span className="col-start-2 min-w-0 text-night @[56rem]:col-start-auto @[56rem]:pt-1">
          <GenderText>{r.event}</GenderText>
        </span>
        <span className="col-start-2 min-w-0 tabular-nums text-night empty:hidden @[56rem]:col-start-auto @[56rem]:pt-1 @[56rem]:empty:block">
          {marks && <span className="block">{marks}</span>}
          {r.below && <span className="mt-0.5 inline-block rounded bg-amber/30 px-2 py-0.5 text-sm font-semibold">{r.below}</span>}
        </span>
        <span className="col-start-2 min-w-0 @[56rem]:col-start-auto @[56rem]:pt-1">
          <span className={cn('inline-block rounded px-2 py-0.5 text-sm font-semibold text-night', STATUS_LOOK[r.status])}>{REQUEST_STATUS[r.status]}</span>
          {r.entry && <span className="ml-2 text-night">entry {r.entry}</span>}
          <span className="block text-sm text-muted-foreground">Asked {r.asked}</span>
          {r.note && <span className="block break-words text-night">Reason: {r.note}</span>}
        </span>
      </Box>
    </li>
  )
}
