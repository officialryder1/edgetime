'use client'

// One heat or group: every athlete in one table, each box saved on leaving it. Jumps and throws have their attempts or
// bars as columns, and their best attempt is the result. The Finished switch makes the results official and locks them.
import { Check, CirclePlus, Delete, EllipsisVertical, Eye, EyeOff, ListOrdered, Monitor, NotebookPen, Printer, Ruler, UserX, Users } from 'lucide-react'
import Link from 'next/link'
import { DropdownMenu } from 'radix-ui'
import { flushSync } from 'react-dom'
import { useState, useTransition, type CSSProperties, type FocusEvent, type ReactNode } from 'react'
import { approveHeat, markDns, moveBar, removeLast, reopenHeat, saveAttempts, saveBarHeights, saveExtra, saveResult, saveWind, setEventHidden, setTwoPeople, type Saved } from '@/app/(app)/competitions/result-actions'
import { AttemptBox, Unit } from '@/components/competitions/attempt-box'
import { CONTROL, MENU, MENU_ITEM, SaveNote, useBoxes } from '@/components/competitions/use-boxes'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { Input } from '@/components/ui/input'
import { Ask, Modal } from '@/components/ui/modal'
import { nameColor, type AthleteSex } from '@/lib/athletes'
import { ATTEMPT_CHOICES, BAR_CHOICES, MAX_ATTEMPTS, readAttempt, readCell } from '@/lib/field'
import { recordLabel } from '@/lib/records'
import { MARK_EXAMPLE, feetInches, parseMark, parseReaction, parseWind, quickMark, STATUS_LABEL, STATUS_MEANING, type ResultKind, type ResultStatus } from '@/lib/results'
import { cn } from '@/lib/utils'

export type HeatRow = {
  entryId: string
  position: number
  bib: number | null
  name: string
  detail: string
  countryCode: string | null
  photo?: string
  sex?: AthleteSex | null
  /** Bests before this round, formatted, and a new best set here. */
  pb: string | null
  sb: string | null
  best: 'PB' | 'SB' | null
  /** A record broken ("MR") or equalled ("=MR"). */
  record: string | null
  scratched: boolean
  /** Marked absent at check-in and nothing typed yet: DNS, which the database saves with the first result or on approval. */
  absent: boolean
  status: ResultStatus | null
  /** Which version of the result this is; null without one. */
  revision: number | null
  /** Written so it reads back unchanged, and as shown to people. */
  mark: string
  shown: string
  note: string
  place: number | null
  /** Through as things stand, and what officials chose by hand: Q, q, '-' for not through, '' for nothing. */
  qualifier: 'Q' | 'q' | null
  advance: string
  reaction: string
  /** The best, in centimetres, for feet and inches. */
  cm: number | null
  /** Attempts or bars, for jumps and throws. */
  boxes: { name: string; label: string; mark: string; wind: string; best: 'PB' | 'SB' | null }[]
  /** Horizontal events: in the best 8 after three rounds, so has attempts 4 to 6. */
  inFinal: boolean
  /** Three failures in a row, or retired. */
  out: boolean
}

const BOXES = 'grid gap-1.5 @[44rem]:grid-cols-[repeat(var(--boxes),minmax(0,5rem))] @[44rem]:justify-end @[44rem]:gap-1'
const SORTS = ['place', 'lane', 'name', 'bib'] as const
type Sort = (typeof SORTS)[number]
const ADVANCE = [
  { value: '', label: 'Let the results decide' },
  { value: 'Q', label: 'Q, through on place' },
  { value: 'q', label: 'q, through on time or mark' },
  { value: '-', label: 'Not through' },
]

const STATUS = 'whitespace-nowrap rounded-sm border border-night/25 px-2 py-1 text-[15px] font-semibold text-night'

export function HeatTable({
  competitionId,
  heatId,
  rows,
  kind,
  road,
  byAttempts,
  statuses,
  placeWord,
  unitWord,
  wind,
  attemptWind,
  advances,
  reactions,
  heights,
  finished,
  finishedNote,
  pending,
  canEnter,
  canFinish,
  canManage,
  twoPeople,
  event,
  links,
  heading,
  lastChange,
}: {
  competitionId: string
  heatId: string
  /** In lane or start order. */
  rows: HeatRow[]
  kind: ResultKind
  road: boolean
  byAttempts: boolean
  statuses: ResultStatus[]
  placeWord: string
  unitWord: string
  /** The heat's wind, or null when this event has none. */
  wind: string | null
  attemptWind: boolean
  /** This round sends athletes on to another. */
  advances: boolean
  /** Reaction times are measured: races in lanes. */
  reactions: boolean
  /** Bar heights as typed, or null when there is no bar. */
  heights: string | null
  finished: boolean
  finishedNote: string | null
  /** The first of two approvals is in; the final one is not. */
  pending: { note: string; mine: boolean } | null
  canEnter: boolean
  canFinish: boolean
  canManage: boolean
  twoPeople: boolean
  event: { id: string; hidden: boolean }
  links: { print: string; startList: string | null; scoreboard: string }
  heading: ReactNode
  lastChange: string
}) {
  const [sort, setSort] = useState<Sort | null>(null)
  const [showNotes, setShowNotes] = useState(false)
  const [asking, setAsking] = useState<'reopen' | 'dns' | 'bars' | 'remove' | null>(null)
  const [feet, setFeet] = useState(false)
  // Attempt columns opened with the plus; columns with something in them always show.
  const [opened, setOpened] = useState(1)

  const locked = finished || !canEnter
  const { drafts, setDrafts, errors, setErrors, note, setNote, saving, run, type, forget, fail, box, still, holding, router } = useBoxes(locked)
  const missing = rows.filter((r) => !r.status && !r.absent).length
  // The approval this official can give now. With two people asked for, the final one comes from someone else than the first.
  const step = finished || !canEnter || missing > 0 ? null : twoPeople && !pending ? 'first' : canFinish && !pending?.mine ? 'final' : null

  // Sent along, so nobody approves a result that is not on their screen.
  const approve = (first: boolean) => {
    const shown = (box: 'advance' | 'reaction') => Object.fromEntries(rows.map((r) => [r.entryId, drafts[`${r.entryId}:${box}`] ?? r[box]]).filter(([, value]) => value))
    const seen = {
      results: Object.fromEntries(rows.flatMap((r) => (r.revision === null ? [] : [[r.entryId, r.revision]]))),
      wind: wind === null ? null : (drafts.wind ?? wind),
      advance: advances ? shown('advance') : null,
      reaction: reactions ? shown('reaction') : null,
    }
    run(() => approveHeat(competitionId, heatId, seen, first), {}, undefined, first ? undefined : () => setSort(null))
  }

  const leaveMark = (r: HeatRow) => {
    const key = `${r.entryId}:mark`
    const typed = drafts[key]
    if (typed === undefined) return
    const value = quickMark(typed, kind, road)
    if (value === r.mark) return forget(key)
    if (value) {
      const read = parseMark(value, kind)
      if (!read.ok) return fail(key, read.message)
    }
    type(key, value)
    run(() => saveResult(competitionId, heatId, r.entryId, { mark: value }), { [key]: value }, key)
  }

  const leaveWind = () => {
    const typed = drafts.wind?.trim()
    if (typed === undefined) return
    if (typed === wind) return forget('wind')
    const read = parseWind(typed)
    if (!read.ok) return fail('wind', read.message)
    type('wind', typed)
    run(() => saveWind(competitionId, heatId, typed), { wind: typed }, 'wind')
  }

  const leaveBar = (bar: string) => {
    const key = `bar:${bar}`
    const typed = drafts[key]
    if (typed === undefined) return
    const value = quickMark(typed, 'height')
    if (value === bar || !value) return forget(key)
    const read = parseMark(value, 'height')
    if (!read.ok) return fail(key, read.message)
    type(key, value)
    run(() => moveBar(competitionId, heatId, Math.round(Number(bar) * 100), value), { [key]: value }, key)
  }

  const leaveReaction = (r: HeatRow) => {
    const key = `${r.entryId}:reaction`
    const typed = drafts[key]?.trim()
    if (typed === undefined) return
    if (typed === r.reaction) return forget(key)
    const read = parseReaction(typed)
    if (!read.ok) return fail(key, read.message)
    type(key, typed)
    run(() => saveExtra(competitionId, heatId, r.entryId, { reaction: typed }), { [key]: typed }, key)
  }

  const leaveNote = (r: HeatRow) => {
    const key = `${r.entryId}:note`
    const typed = drafts[key]?.trim()
    if (typed === undefined) return
    if (typed === r.note) return forget(key)
    type(key, typed)
    run(() => saveResult(competitionId, heatId, r.entryId, { note: typed }), { [key]: typed }, key)
  }

  // Only the boxes changed here are sent: the others may have been filled in by someone else since this page was opened.
  const leaveBox = (r: HeatRow, name: string, e: FocusEvent<HTMLInputElement>) => {
    // On to this jump's wind: save the two together.
    if (e.relatedTarget instanceof HTMLElement && e.relatedTarget.dataset.col === `${name}:wind` && e.relatedTarget.closest('li') === e.target.closest('li')) return
    const at = (box: string, part: 'mark' | 'wind') => `${r.entryId}:${box}:${part}`
    const mine = r.boxes.filter((b) => drafts[at(b.name, 'mark')] !== undefined || drafts[at(b.name, 'wind')] !== undefined)
    if (mine.length === 0) return
    const sent: Record<string, string> = {}
    const values: Record<string, string> = {}
    for (const b of r.boxes) {
      const key = at(b.name, 'mark')
      const mark = kind === 'distance' ? quickMark(drafts[key] ?? b.mark, 'distance') : (drafts[key] ?? b.mark).trim()
      const gust = (drafts[at(b.name, 'wind')] ?? b.wind).trim()
      if (drafts[key] !== undefined) sent[key] = mark
      if (drafts[at(b.name, 'wind')] !== undefined) sent[at(b.name, 'wind')] = gust
      const measured = /^\d/.test(mark)
      const value = measured && gust ? `${mark} ${gust}` : mark
      const read = kind === 'distance' ? readAttempt(value, attemptWind) : readCell(mark)
      if (!read.ok) return b.name === name || errors[key] ? fail(key, read.message) : undefined
      if (mark !== b.mark || (measured && gust !== b.wind)) values[b.name] = value
    }
    if (Object.keys(values).length === 0) {
      // A wind waits for its jump; anything else went back to what is saved.
      setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => sent[k] === undefined || (k.endsWith(':wind') && v !== ''))))
      return
    }
    setDrafts((d) => ({ ...d, ...sent }))
    run(() => saveAttempts(competitionId, heatId, r.entryId, values), sent, at(name, 'mark'))
  }

  const by = sort ?? (finished ? 'place' : 'lane')
  const compare: Record<Sort, (a: HeatRow, b: HeatRow) => number> = {
    place: (a, b) => (a.place ?? 999) - (b.place ?? 999),
    lane: () => 0,
    name: (a, b) => a.name.localeCompare(b.name),
    bib: (a, b) => (a.bib ?? 99999) - (b.bib ?? 99999),
  }
  const shown = still([...rows].sort((a, b) => compare[by](a, b) || a.position - b.position))

  const typedIn = (name: string) => rows.some((r) => r.boxes.some((b) => b.name === name && b.mark) || drafts[`${r.entryId}:${name}:mark`])
  const all = rows[0]?.boxes ?? []
  const used = all.reduce((n, b, i) => (typedIn(b.name) ? i + 1 : n), 0)
  const boxCount = kind === 'height' ? all.length : Math.max(used, locked ? 1 : opened)
  const lastBox = all[boxCount - 1]
  const nextBar = heights ? nextHeight(heights) : null
  // Until the table is back with the new height, a try would be saved at the old one.
  const movingBar = saving && Object.keys(drafts).some((k) => k.startsWith('bar:'))
  // Three attempts or five bars fit beside the name; more get a line of their own, each with its label.
  const columns = boxCount <= (kind === 'height' ? 5 : 3)
  const inColumns = byAttempts && columns && boxCount > 0
  const layout = 'grid-cols-[2.25rem_minmax(0,1fr)_7.5rem] @[44rem]:grid-cols-[var(--cols)]'
  const style = {
    '--boxes': Math.min(Math.max(boxCount, 1), kind === 'height' ? 8 : MAX_ATTEMPTS),
    '--cols': [
      '2.25rem',
      !byAttempts && '2.5rem',
      'minmax(0,1fr)',
      '2.75rem',
      advances && '3rem',
      '4.75rem',
      reactions && '4.25rem',
      byAttempts ? '4.25rem' : '7rem',
      inColumns && `minmax(0,${Math.min(boxCount * (kind === 'height' ? 3.75 : 5), advances ? 17 : 20)}rem)`,
    ]
      .filter(Boolean)
      .join(' '),
  } as CSSProperties

  const askRemove = () => {
    if (!lastBox) return
    if (typedIn(lastBox.name)) return setAsking('remove')
    if (kind === 'height') return run(() => removeLast(competitionId, heatId, lastBox.name))
    setOpened(boxCount - 1)
  }
  const tick = (
    <span className="grid size-4 shrink-0 place-items-center">
      <DropdownMenu.ItemIndicator>
        <Check aria-hidden className="size-4 text-sprint-deep" />
      </DropdownMenu.ItemIndicator>
    </span>
  )

  return (
    <section aria-labelledby="heat-title">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {heading}
        <div className="flex flex-wrap items-center gap-2">
          {canManage && pending && !finished && <span className={STATUS}>Pending</span>}
          {!canManage ? (
            // Officials: one clear button for the step that is theirs, not a switch.
            <>
              <span className={cn(STATUS, finished && 'border-night bg-night text-amber')}>
                {finished ? 'Approved' : pending ? 'Pending' : missing === 0 ? 'Waiting for approval' : 'Not finished'}
              </span>
              {finished && canFinish && (
                <Button type="button" variant="outline" onClick={() => setAsking('reopen')}>
                  Reopen
                </Button>
              )}
              {step === 'first' && (
                <Button type="button" onClick={() => approve(true)}>
                  Approve results
                </Button>
              )}
              {step === 'final' && (
                <Button type="button" onClick={() => approve(false)}>
                  {twoPeople ? 'Give final approval' : 'Approve results'}
                </Button>
              )}
            </>
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={finished}
              onClick={() => (finished ? setAsking('reopen') : approve(false))}
              className="flex min-h-11 items-center gap-2.5 rounded-md px-2 text-[16px] font-semibold text-night focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <span aria-hidden className={cn('flex h-6 w-11 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none', finished ? 'bg-sprint-deep' : 'bg-night/30')}>
                <span className={cn('size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none', finished && 'translate-x-5')} />
              </span>
              Finished
            </button>
          )}
          {links.startList && (
            <Button asChild variant="outline">
              <Link href={links.startList}>{canManage ? 'Seed' : 'Start list'}</Link>
            </Button>
          )}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger aria-label="More for these results" title="More" className="grid size-11 place-items-center rounded-md text-night hover:bg-ice focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <EllipsisVertical aria-hidden className="size-5" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" collisionPadding={8} className={MENU}>
                <DropdownMenu.Label className="px-3 py-1.5 text-[14px] text-muted-foreground">Sort by</DropdownMenu.Label>
                <DropdownMenu.RadioGroup value={by} onValueChange={(v) => setSort(v as Sort)}>
                  {SORTS.map((v) => (
                    <DropdownMenu.RadioItem key={v} value={v} className={MENU_ITEM}>
                      {tick} {{ place: 'Place', lane: placeWord, name: 'Name', bib: 'Bib' }[v]}
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
                <DropdownMenu.Separator className="my-1 h-px bg-border" />
                {!locked && (
                  <>
                    <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setShowNotes(!showNotes)}>
                      <NotebookPen aria-hidden className="size-4" /> {showNotes ? 'Hide the note boxes' : 'Edit notes'}
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={MENU_ITEM} disabled={missing === 0} onSelect={() => setAsking('dns')}>
                      <UserX aria-hidden className="size-4" /> Mark DNS
                    </DropdownMenu.Item>
                    {heights && (
                      <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setAsking('bars')}>
                        <ListOrdered aria-hidden className="size-4" /> Change bar heights
                      </DropdownMenu.Item>
                    )}
                  </>
                )}
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href={links.print}>
                    <Printer aria-hidden className="size-4" /> Print or save as PDF
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <a href={links.scoreboard} target="_blank" rel="noopener">
                    <Monitor aria-hidden className="size-4" /> Open the scoreboard
                  </a>
                </DropdownMenu.Item>
                {(kind === 'distance' || kind === 'height') && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setFeet(!feet)}>
                    <Ruler aria-hidden className="size-4" /> {feet ? 'Hide feet and inches' : 'Show feet and inches'}
                  </DropdownMenu.Item>
                )}
                {canManage && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={() => run(() => setEventHidden(competitionId, event.id, !event.hidden))}>
                    {event.hidden ? <Eye aria-hidden className="size-4" /> : <EyeOff aria-hidden className="size-4" />}
                    {event.hidden ? 'Show this event to the public' : 'Hide this event from the public'}
                  </DropdownMenu.Item>
                )}
                {canManage && (
                  <DropdownMenu.CheckboxItem checked={twoPeople} onCheckedChange={(on) => run(() => setTwoPeople(competitionId, on))} className={MENU_ITEM}>
                    {twoPeople ? tick : <Users aria-hidden className="size-4 shrink-0" />}
                    <span className="max-w-52 py-1.5 leading-tight">
                      Two people finish
                      <span className="block text-[13px] text-muted-foreground">Whoever enters results cannot also finish them. For the whole meet.</span>
                    </span>
                  </DropdownMenu.CheckboxItem>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      <div className="mt-3 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
          {wind !== null && (
            <label className="flex items-center gap-2 text-[15px] font-semibold text-night">
              Wind
              <input {...box('wind', wind, 'wind', leaveWind)} inputMode="text" placeholder={locked ? '–' : '+0.0'} className={cn(CONTROL, 'w-20 text-center @[44rem]:h-10')} />
              <span className="font-normal text-muted-foreground">m/s</span>
            </label>
          )}
          {byAttempts && !locked && (
            <div className="flex flex-wrap items-center gap-2">
              {heights === '' ? (
                <Button type="button" variant="outline" onClick={() => setAsking('bars')}>
                  <ListOrdered aria-hidden />
                  Set bar heights
                </Button>
              ) : (
                <Button type="button" variant="outline" disabled={kind === 'distance' ? boxCount >= MAX_ATTEMPTS : saving} onClick={() => (nextBar ? run(() => saveBarHeights(competitionId, heatId, `${heights} ${nextBar}`)) : setOpened(boxCount + 1))}>
                  <CirclePlus aria-hidden />
                  {nextBar ? `Add ${nextBar} m` : 'Add next attempt'}
                </Button>
              )}
              {(kind === 'height' ? boxCount > 0 : boxCount > 1 || used > 0) && (
                <Button type="button" variant="outline" onClick={askRemove}>
                  <Delete aria-hidden />
                  {kind === 'height' ? 'Remove last height' : 'Remove last attempt'}
                </Button>
              )}
            </div>
          )}
        {/* Beside each other, so "Saved" never pushes the table down. */}
        <div className="flex min-w-0 flex-1 basis-80 items-start justify-between gap-4">
          <p className="max-w-[60ch] text-[15px] text-muted-foreground">
            {finished
              ? `${finishedNote ?? 'Finished.'}${canManage ? ' Switch Finished off to correct something.' : canFinish ? ' Reopen them to correct something.' : ''}`
              : !canEnter
                ? 'You can look at these results, but not change them.'
                : missing === 0
                  ? canManage
                    ? `${pending?.note ?? 'Everyone has a result.'} Switch Finished on to make it official.`
                    : step === 'final'
                      ? `${pending?.note ?? 'Everyone has a result.'} Check them, then approve them to make them official.`
                      : step === 'first'
                        ? 'Everyone has a result. Check them, then approve them. They stay pending until a head official gives the final approval.'
                        : `${pending?.note ?? 'Everyone has a result.'} They count once a head official gives the final approval.${pending ? ' Changing a result takes the first approval back.' : ''}`
                  : `${missing} of ${rows.length} still without a result.`}{' '}
            {lastChange}
          </p>
          <SaveNote saving={saving} note={note} />
        </div>
      </div>

      <div className="@container mt-2">
        {heights && !locked && (
          <div role="group" aria-labelledby="bars-title" className="mb-2 flex flex-wrap items-center gap-1.5">
            <span id="bars-title" className="mr-1 text-[15px] font-semibold text-night">
              Heights (m)
            </span>
            {heights.split(' ').map((bar, i) => (
              <input
                key={bar}
                {...box(`bar:${bar}`, bar, 'bar', () => leaveBar(bar))}
                disabled={saving}
                aria-label={`Height ${i + 1}, in metres`}
                inputMode="decimal"
                maxLength={5}
                className={cn(CONTROL, 'w-[4.25rem] text-center font-semibold')}
              />
            ))}
          </div>
        )}
        <div
          className="rounded-lg border border-border border-t-[3px] border-t-sprint bg-line"
          style={style}
          {...holding(shown)}
        >
          <div aria-hidden className={cn('hidden items-end gap-x-2 border-b border-border px-3 py-2 text-[14px] font-semibold text-night/75 @[44rem]:grid', layout)}>
            <span>Place</span>
            {!byAttempts && <span>{placeWord}</span>}
            <span>Athlete</span>
            <span>Bib</span>
            {advances && <span title="Through to the next round">Adv.</span>}
            <span>Status</span>
            {reactions && <span title="Reaction time, in seconds">React.</span>}
            <span className="text-right">Result{byAttempts && ' (m)'}</span>
            {inColumns && (
              <span className={BOXES}>
                {all.slice(0, boxCount).map((b) => (
                  <span key={b.name} className="text-center tabular-nums">
                    {b.label}
                    {kind === 'height' && ' m'}
                  </span>
                ))}
              </span>
            )}
          </div>
          <ol className="divide-y divide-border">
            {shown.map((r) => {
              const status = (drafts[`${r.entryId}:status`] as ResultStatus | undefined) ?? r.status ?? (r.absent ? 'dns' : 'ok')
              const problem = Object.entries(errors).find(([k]) => k.startsWith(r.entryId))?.[1]
              const flags = (
                <>
                  {r.best && (
                    <abbr title={r.best === 'PB' ? 'New personal best' : 'New season best'} className="font-bold text-sprint-deep no-underline">
                      {r.best}
                    </abbr>
                  )}{' '}
                  {r.record && (
                    <abbr title={recordLabel(r.record)} className="font-extrabold text-night no-underline">
                      {r.record}
                    </abbr>
                  )}
                </>
              )
              return (
                <li key={r.entryId} aria-label={r.name} className={cn('grid items-center gap-x-2 gap-y-2 px-3 py-3 @[44rem]:py-2', layout, r.out && 'bg-night/[0.03]')}>
                  <span aria-label={r.place ? `Place ${r.place}` : 'No place yet'} className={cn('font-display text-[20px] font-bold tabular-nums', r.place ? 'text-night' : 'text-muted-foreground')}>
                    {r.place ?? '–'}
                  </span>
                  {!byAttempts && <span className="hidden font-display text-[17px] font-semibold tabular-nums text-night @[44rem]:block">{r.position}</span>}
                  <div className="col-span-2 flex min-w-0 items-center gap-2.5 @[44rem]:col-span-1">
                    <Avatar src={r.photo} name={r.name} className="size-9 text-[13px]" />
                    <div className="min-w-0 flex-1">
                      <span className={cn('flex items-center gap-1.5 text-[16px] font-semibold leading-tight', r.scratched ? 'text-muted-foreground' : 'text-night')}>
                        <Flag code={r.countryCode} />
                        <span className={cn('min-w-0 break-words', nameColor(r.sex))}>{r.name}</span>
                      </span>
                      <span className="block text-[14px] leading-snug text-muted-foreground">
                        <span className={cn(!byAttempts && '@[44rem]:hidden')}>
                          {placeWord} {r.position}
                          <span className="@[44rem]:hidden">{r.bib !== null && `, bib ${r.bib}`}</span>
                          {', '}
                        </span>
                        {r.detail}
                        {r.scratched && <span className="font-semibold text-destructive"> Scratched</span>}
                      </span>
                      {(r.pb || r.sb) && (
                        <span className="block text-[13px] tabular-nums text-muted-foreground">
                          {r.pb && `PB ${r.pb}`}
                          {r.pb && r.sb && ', '}
                          {r.sb && `SB ${r.sb}`}
                        </span>
                      )}
                      {r.note && !showNotes && <span className="block text-[14px] text-night">Note: {r.note}</span>}
                    </div>
                  </div>
                  <span className="hidden font-display text-[17px] font-semibold tabular-nums text-night @[44rem]:block">{r.bib ?? '–'}</span>
                  {advances && (
                    <Advance
                      name={r.name}
                      qualifier={r.qualifier}
                      hand={drafts[`${r.entryId}:advance`] ?? r.advance}
                      disabled={locked || !r.status}
                      onChoose={(value) => {
                        const key = `${r.entryId}:advance`
                        type(key, value)
                        run(() => saveExtra(competitionId, heatId, r.entryId, { advance: value }), { [key]: value }, key)
                      }}
                    />
                  )}

                  <select
                    aria-label={`Status of ${r.name}`}
                    value={status}
                    disabled={locked}
                    onChange={(e) => {
                      const key = `${r.entryId}:status`
                      const value = e.target.value
                      // A time typed before choosing DNS no longer counts.
                      setDrafts((d) => ({ ...Object.fromEntries(Object.entries(d).filter(([k]) => k !== `${r.entryId}:mark`)), [key]: value }))
                      setErrors({})
                      // They came after all: nothing is saved yet, so this only opens the boxes.
                      if (r.absent && value === 'ok') return
                      run(() => saveResult(competitionId, heatId, r.entryId, { status: value }), { [key]: value }, key)
                    }}
                    className={cn(CONTROL, 'px-1.5 disabled:appearance-none', !advances && 'col-start-2 @[44rem]:col-start-auto', status !== 'ok' && 'font-semibold text-destructive disabled:text-destructive')}
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s} title={s === 'ok' ? undefined : STATUS_MEANING[s]}>
                        {s === 'ok' ? 'OK' : STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  {reactions && (
                    <label className={cn('order-last col-span-2 col-start-2 flex items-center gap-2 text-[14px] text-muted-foreground @[44rem]:order-none @[44rem]:col-span-1 @[44rem]:col-start-auto', locked && !r.reaction && '@max-[44rem]:hidden')}>
                      <span className="@[44rem]:hidden">Reaction</span>
                      <input
                        {...box(`${r.entryId}:reaction`, r.reaction, 'reaction', () => leaveReaction(r))}
                        disabled={locked || status !== 'ok'}
                        inputMode="decimal"
                        aria-label={`Reaction time of ${r.name}`}
                        className={cn(CONTROL, 'text-center placeholder:text-muted-foreground/60')}
                      />
                    </label>
                  )}

                  {byAttempts ? (
                    <span className="text-right font-display text-[20px] font-bold tabular-nums leading-tight text-night">
                      {r.status ? r.shown : r.absent ? 'DNS' : '–'}
                      {feet && r.cm !== null && <span className="block font-sans text-[13px] font-medium text-muted-foreground">{feetInches(r.cm)}</span>}
                      <span className="block font-sans text-[13px]">{flags}</span>
                    </span>
                  ) : (
                    <span className="min-w-0">
                      <input
                        {...box(`${r.entryId}:mark`, r.mark, 'mark', () => leaveMark(r))}
                        disabled={locked || status !== 'ok'}
                        inputMode={kind === 'points' ? 'numeric' : 'decimal'}
                        placeholder={status === 'ok' && !locked ? MARK_EXAMPLE[kind].split(' or ')[0] : ''}
                        aria-label={`Result of ${r.name}`}
                        className={cn(CONTROL, 'text-right font-display text-[19px] font-semibold placeholder:font-normal placeholder:text-muted-foreground/60')}
                      />
                      {(r.best || r.record) && <span className="mt-0.5 block text-right text-[13px]">{flags}</span>}
                    </span>
                  )}

                  {byAttempts && boxCount > 0 && (
                    <div
                      className={cn(BOXES, 'col-span-3 @[44rem]:col-span-1', kind === 'height' ? 'grid-cols-4' : 'grid-cols-3', !columns && '@[44rem]:col-span-full @[44rem]:justify-start @[44rem]:pl-11')}
                    >
                      {r.boxes.slice(0, boxCount).map((b, i) => {
                        const key = `${r.entryId}:${b.name}`
                        const later = kind === 'distance' && i >= 3 && !r.inFinal && !b.mark
                        const label = `${kind === 'height' ? `Bar ${b.label}` : `Attempt ${b.label}`}, ${r.name}`
                        return (
                          <div key={b.name} className="grid content-start gap-1">
                            <span aria-hidden className={cn('text-center text-[13px] font-semibold tabular-nums text-muted-foreground', columns && '@[44rem]:hidden')}>
                              {b.label}
                              {kind === 'height' && ' m'}
                            </span>
                            <AttemptBox
                              {...box(`${key}:mark`, b.mark, `${b.name}:mark`, (e) => leaveBox(r, b.name, e))}
                              choices={kind === 'height' ? BAR_CHOICES : ATTEMPT_CHOICES}
                              unit={kind === 'height' ? '' : 'm'}
                              // Letters come from the list, so phones get the number keys, or none at a bar.
                              inputMode={kind === 'height' ? 'none' : 'decimal'}
                              placeholder={locked || kind === 'height' ? '' : 'm'}
                              onPick={(value, el) => {
                                const now = (drafts[`${key}:mark`] ?? b.mark).toLowerCase()
                                // Drawn first, so leaving the box saves what was picked.
                                flushSync(() => type(`${key}:mark`, value === 'r' && /^xx?$/.test(now) ? `${now}r` : value))
                                el.blur()
                              }}
                              disabled={locked || movingBar || (status !== 'ok' && status !== 'nm')}
                              aria-label={label}
                              maxLength={kind === 'height' ? 4 : 8}
                              className={cn('px-1 text-center font-semibold placeholder:font-normal placeholder:text-muted-foreground', kind === 'height' ? 'uppercase' : cn('@[44rem]:text-[15px]', /^\d/.test(drafts[`${key}:mark`] ?? b.mark) && 'pr-5 @[44rem]:pr-3.5'), later && 'border-dashed', b.mark && b.mark === r.mark && 'border-sprint-deep')}
                            />
                            {attemptWind && (
                              <span className="relative block">
                                <input
                                  {...box(`${key}:wind`, b.wind, `${b.name}:wind`, (e) => leaveBox(r, b.name, e))}
                                  disabled={locked || (status !== 'ok' && status !== 'nm')}
                                  aria-label={`Wind, ${label}`}
                                  placeholder={locked ? '' : 'wind m/s'}
                                  maxLength={4}
                                  className={cn(CONTROL, 'px-1 text-center text-[14px] placeholder:text-[12px] placeholder:text-muted-foreground @[44rem]:h-7', (drafts[`${key}:wind`] ?? b.wind) && 'pr-7 @[44rem]:pr-6')}
                                />
                                <Unit show={Boolean(drafts[`${key}:wind`] ?? b.wind)}>m/s</Unit>
                              </span>
                            )}
                            {b.best && <abbr title={b.best === 'PB' ? 'Better than the personal best before today' : 'Better than the season best before today'} className="text-center text-[12px] font-bold text-sprint-deep no-underline">{b.best}</abbr>}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {showNotes && !locked && (
                    <label className="col-span-full flex items-center gap-2 text-[14px] text-muted-foreground">
                      Note
                      <input {...box(`${r.entryId}:note`, r.note, 'note', () => leaveNote(r))} maxLength={100} placeholder="Only the people running the meet see this" aria-label={`Note about ${r.name}`} className={CONTROL} />
                    </label>
                  )}
                  {problem && (
                    <p role="alert" className="col-span-full text-[15px] font-medium text-destructive">
                      {problem}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {!locked && (
        <p className="mt-3 max-w-[75ch] text-[15px] text-muted-foreground">
          {kind === 'height'
            ? 'Click a box to pick: O cleared, XO or XXO cleared after failures, XXX out, – passed, R retired. You can type them too. The heights above the table can be changed; the next one follows the last step.'
            : byAttempts
              ? `Type each mark like 7.45 or 745${attemptWind ? ', with its wind below' : ''}. Click a box to pick X (foul), – (pass) or R (retired). The best one becomes the result. After three rounds the best 8 usually take three more; you can add up to ${MAX_ATTEMPTS}.`
              : kind === 'points'
                ? 'Type whole points.'
                : road
                  ? 'Type times like 30:12 or 1:05:30.'
                  : 'Type 10.85, or just 1085. For minutes, 1:52.34 or 15234.'}{' '}
          Every box saves when you leave it, and Enter takes you to the next athlete. Empty a box to take it back.
        </p>
      )}

      {asking && (
        <Modal onClose={() => setAsking(null)}>
          {(close) =>
            asking === 'dns' ? (
              <>
                <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
                  Mark {missing} as DNS?
                </h2>
                <p className="mt-3 text-[16px]">Everyone here without a result is marked as did not start. You can still change each one.</p>
                <ul className="mt-3 list-disc pl-5 text-[15px]">
                  {rows
                    .filter((r) => !r.status)
                    .map((r) => (
                      <li key={r.entryId} className="font-medium">
                        <Flag code={r.countryCode} className="mr-1.5" />
                        <span className={nameColor(r.sex)}>{r.name}</span>
                      </li>
                    ))}
                </ul>
                <Ask onClose={close}>
                  <Button
                    type="button"
                    onClick={() => {
                      close()
                      run(() => markDns(competitionId, heatId))
                    }}
                  >
                    Mark DNS
                  </Button>
                </Ask>
              </>
            ) : asking === 'remove' && lastBox ? (
              <>
                <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
                  {kind === 'height' ? `Remove the height ${lastBox.label}?` : `Remove attempt ${lastBox.label}?`}
                </h2>
                <p className="mt-3 text-[16px]">
                  What {rows.filter((r) => r.boxes.some((b) => b.name === lastBox.name && b.mark)).length} of {rows.length} athletes did there is deleted, and their results follow from what is left.
                </p>
                <Ask onClose={close}>
                  <Button
                    type="button"
                    onClick={() => {
                      close()
                      const sent = Object.fromEntries(Object.entries(drafts).filter(([k]) => k.includes(`:${lastBox.name}:`)))
                      run(() => removeLast(competitionId, heatId, lastBox.name), sent, undefined, () => setOpened(Math.max(1, boxCount - 1)))
                    }}
                  >
                    Remove
                  </Button>
                </Ask>
              </>
            ) : asking === 'reopen' ? (
              <OneField
                title={`Reopen this ${unitWord.toLowerCase()}?`}
                text="Its results stop being official until they are approved again. Say why, for the record."
                label="Reason"
                saved=""
                example="For example: lanes 3 and 4 were swapped"
                action="Reopen"
                onClose={close}
                onSave={(why) => reopenHeat(competitionId, heatId, why)}
                onDone={() => {
                  setNote({ tone: 'saved', text: 'Open again' })
                  router.refresh()
                }}
              />
            ) : (
              <OneField
                title="Bar heights"
                text="Lowest first, in metres. You can add higher bars as the event goes on."
                label="Heights"
                saved={heights ?? ''}
                example="1.50 1.55 1.60 1.65"
                action="Save heights"
                onClose={close}
                onSave={(raw) => saveBarHeights(competitionId, heatId, raw)}
                onDone={() => {
                  setNote({ tone: 'saved', text: 'Saved' })
                  router.refresh()
                }}
              />
            )
          }
        </Modal>
      )}
    </section>
  )
}

/** The last bar plus the last step up: "1.50 1.55" gives "1.60". */
function nextHeight(heights: string): string {
  const cm = heights.split(' ').map((h) => Math.round(Number(h) * 100))
  const last = cm.at(-1) ?? 0
  return ((last + (cm.length > 1 ? last - cm.at(-2)! : 5)) / 100).toFixed(2)
}

/** Who goes through: the letter the results give, or one chosen by hand (underlined). */
function Advance({ name, qualifier, hand, disabled, onChoose }: { name: string; qualifier: 'Q' | 'q' | null; hand: string; disabled: boolean; onChoose: (value: string) => void }) {
  const letter = hand === '' ? qualifier : hand === '-' ? null : hand
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        disabled={disabled}
        aria-label={`Through to the next round, ${name}: ${letter ?? 'no'}${hand ? ', chosen by hand' : ''}`}
        title={hand ? 'Chosen by hand' : 'Worked out from the results'}
        className="flex h-11 w-full items-center justify-center rounded-md border border-input bg-line focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:border-transparent disabled:bg-transparent @[44rem]:h-9"
      >
        <span className={cn('font-display text-[17px] font-bold', letter ? 'text-sprint-deep' : 'text-muted-foreground', hand && 'underline decoration-2 underline-offset-4')}>{letter ?? '–'}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" collisionPadding={8} className="z-40 min-w-56 rounded-md border border-border bg-line p-1 shadow-[0_18px_40px_-20px_rgba(12,30,48,.6)]">
          <DropdownMenu.RadioGroup value={hand} onValueChange={onChoose}>
            {ADVANCE.map((a) => (
              <DropdownMenu.RadioItem key={a.value} value={a.value} className="flex min-h-11 cursor-default select-none items-center gap-3 rounded-sm px-3 text-[15px] text-night outline-none data-[highlighted]:bg-ice">
                <span className="grid size-4 shrink-0 place-items-center">
                  <DropdownMenu.ItemIndicator>
                    <Check aria-hidden className="size-4 text-sprint-deep" />
                  </DropdownMenu.ItemIndicator>
                </span>
                {a.label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

/** A pop-up with one box. It stays open, with what was typed, until it is saved. */
function OneField({ title, text, label, saved, example, action, onClose, onSave, onDone }: { title: string; text: string; label: string; saved: string; example: string; action: string; onClose: () => void; onSave: (value: string) => Promise<Saved>; onDone: () => void }) {
  const [value, setValue] = useState(saved)
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const result = await onSave(value).catch(() => ({ message: 'Not saved. Check your connection, then try again.' }))
          if (result.message) return setMessage(result.message)
          onDone()
          onClose()
        })
      }}
    >
      <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
        {title}
      </h2>
      <p className="mt-3 text-[16px]">{text}</p>
      <label className="mt-4 grid gap-1.5 text-[15px] font-semibold">
        {label}
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={example} aria-invalid={message ? true : undefined} maxLength={300} autoFocus />
      </label>
      {message && (
        <p role="alert" className="mt-2 text-[15px] font-medium text-destructive">
          {message}
        </p>
      )}
      <Ask onClose={onClose}>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : action}
        </Button>
      </Ask>
    </form>
  )
}
