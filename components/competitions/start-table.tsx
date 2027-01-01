'use client'

// One heat, or every heat of the round together: lane, heat, bests and seed mark of each athlete, each box saved
// on leaving it. Bibs only show here; they are changed on Participants and bibs. Ticked athletes are moved, scratched or taken off together. Lanes lock once results are entered.
import { Check, Ellipsis, EllipsisVertical, Eye, EyeOff, ListX, Monitor, NotebookPen, Printer, Trophy, UserMinus, UserPlus, UserX, X } from 'lucide-react'
import Link from 'next/link'
import { DropdownMenu } from 'radix-ui'
import { useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { setEventHidden } from '@/app/(app)/competitions/result-actions'
import { addAthletes, clearStartList, moveToHeat, saveEntryBox, savePlace, setScratched, takeOff, type EntryBox } from '@/app/(app)/competitions/start-list-actions'
import { SeedForm } from '@/components/competitions/start-list-forms'
import { CONTROL, MENU, MENU_ITEM, SaveNote, useBoxes } from '@/components/competitions/use-boxes'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { Input } from '@/components/ui/input'
import { Ask, Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { nameColor, type AthleteSex } from '@/lib/athletes'
import type { CheckMark } from '@/lib/check-in'
import { parseMark, quickMark, type ResultKind } from '@/lib/results'
import { cn } from '@/lib/utils'

type Person = { entryId: string; name: string; detail: string; countryCode: string | null; photo?: string; sex: AthleteSex | null; /** From the call room. */ checkIn: CheckMark | null }
export type StartRow = Person & {
  id: string
  athleteId: string | null
  heatId: string
  heatNumber: number
  position: number
  bib: number | null
  scratched: boolean
  /** Written so they read back unchanged. */
  pb: string
  sb: string
  seed: string
  note: string
  /** Best first when sorting by personal best; null goes last. */
  pbValue: number | null
  /** Later rounds: the mark and Q or q that brought them here. */
  through: string
}
export type Unplaced = Person & { mark: string }

const SORTS = ['lane', 'name', 'bib', 'pb'] as const
type Sort = (typeof SORTS)[number]

export function StartTable({
  competitionId,
  roundId,
  rows,
  heats,
  oneHeat,
  unplaced,
  kind,
  road,
  relay,
  placeWord,
  shares,
  unitWord,
  previous,
  soFar,
  canManage,
  hasResults,
  event,
  links,
  heading,
  seed,
}: {
  competitionId: string
  roundId: string
  /** In heat, then lane or start order. */
  rows: StartRow[]
  heats: { id: string; number: number }[]
  oneHeat: boolean
  unplaced: Unplaced[]
  kind: ResultKind
  road: boolean
  relay: boolean
  placeWord: string
  /** The 800m: a lane may hold two athletes, 2.1 and 2.2. */
  shares: boolean
  unitWord: string
  /** The round before, "heats", or null in a first round. */
  previous: string | null
  /** An event of a decathlon: shows the points so far, and the bests come only from results, since those typed are for the decathlon. */
  soFar: boolean
  canManage: boolean
  hasResults: boolean
  event: { id: string; hidden: boolean }
  links: { print: string; printAll: string; scoreboard: string; results: string; entries: string }
  heading: ReactNode
  /** For seeding again, or null when the round cannot be seeded now. */
  seed: Omit<ComponentProps<typeof SeedForm>, 'onDone'> | null
}) {
  const [sort, setSort] = useState<Sort>('lane')
  const [showNotes, setShowNotes] = useState(false)
  const [asking, setAsking] = useState<'add' | 'seed' | 'clear' | { off: StartRow[] } | null>(null)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const { drafts, errors, note, saving, run, type, forget, fail, box, still, holding } = useBoxes(!canManage)

  const lanesOpen = canManage && !hasResults
  const heatColumn = heats.length > 1
  const [one, many] = relay ? ['team', 'teams'] : ['athlete', 'athletes']
  const chosen = rows.filter((r) => ticked.has(r.id))
  const compare: Record<Sort, (a: StartRow, b: StartRow) => number> = {
    lane: () => 0,
    name: (a, b) => a.name.localeCompare(b.name),
    bib: (a, b) => (a.bib ?? 99999) - (b.bib ?? 99999),
    pb: (a, b) => (a.pbValue === null || b.pbValue === null ? Number(a.pbValue === null) - Number(b.pbValue === null) : kind === 'time' ? a.pbValue - b.pbValue : b.pbValue - a.pbValue),
  }
  const shown = still([...rows].sort((a, b) => compare[sort](a, b) || a.heatNumber - b.heatNumber || a.position - b.position))

  const leave = (r: StartRow, column: 'lane' | EntryBox, saved: string, work: (value: string) => ReturnType<typeof savePlace>) => {
    const key = `${r.entryId}:${column}`
    const typed = drafts[key]
    if (typed === undefined) return
    const isMark = column === 'pb' || column === 'sb' || column === 'seed'
    const value = isMark ? quickMark(typed, kind, road) : typed.trim().replace(',', '.')
    if (value === saved) return forget(key)
    if (isMark && value) {
      const read = parseMark(value, kind)
      if (!read.ok) return fail(key, read.message)
    }
    if (column === 'lane' && !(shares ? /^[1-9]\d?(\.[12])?$/ : /^[1-9]\d?$/).test(value)) return fail(key, shares ? 'Lane: use a number such as 2, or 2.1 and 2.2 for two athletes in lane 2.' : `${placeWord}: use a whole number from 1 to 99.`)
    type(key, value)
    run(() => work(value), { [key]: value }, key)
  }
  const tick = (id: string, on: boolean) =>
    setTicked((t) => {
      const next = new Set(t)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const together = (work: () => ReturnType<typeof takeOff>) => run(work, {}, undefined, () => setTicked(new Set()))

  const layout = 'grid-cols-[minmax(0,1fr)_2.75rem] @[44rem]:grid-cols-[var(--cols)]'
  const style = {
    '--cols': [canManage && '1.75rem', '3rem', 'minmax(0,1fr)', heatColumn && '3.5rem', !relay && '4rem', '4.75rem', '4.75rem', previous || soFar ? '5.5rem' : '4.75rem', canManage && '2.25rem'].filter(Boolean).join(' '),
  } as CSSProperties
  const checked = (
    <span className="grid size-4 shrink-0 place-items-center">
      <DropdownMenu.ItemIndicator>
        <Check aria-hidden className="size-4 text-sprint-deep" />
      </DropdownMenu.ItemIndicator>
    </span>
  )
  const field = (r: StartRow, column: 'lane' | EntryBox, label: string, saved: string, open: boolean, input: ReactNode) => (
    <label key={column} className={cn('grid gap-0.5 text-[13px] font-medium text-muted-foreground', !open && !saved && '@max-[44rem]:hidden')}>
      <span className="@[44rem]:hidden">{label}</span>
      {input}
    </label>
  )

  return (
    <section aria-labelledby="heat-title">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {heading}
        <div className="flex flex-wrap items-center gap-2">
          {lanesOpen && (
            <Button type="button" variant="outline" onClick={() => setAsking('add')}>
              <UserPlus aria-hidden />
              Add {many}
            </Button>
          )}
          {lanesOpen && seed && (
            <Button type="button" variant="outline" onClick={() => setAsking('seed')}>
              Seed again
            </Button>
          )}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger aria-label="More for this start list" title="More" className="grid size-11 place-items-center rounded-md text-night hover:bg-ice focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <EllipsisVertical aria-hidden className="size-5" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" collisionPadding={8} className={MENU}>
                <DropdownMenu.Label className="px-3 py-1.5 text-[14px] text-muted-foreground">Sort by</DropdownMenu.Label>
                <DropdownMenu.RadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>
                  {SORTS.filter((v) => !(relay && v === 'bib')).map((v) => (
                    <DropdownMenu.RadioItem key={v} value={v} className={MENU_ITEM}>
                      {checked} {{ lane: oneHeat || !heatColumn ? placeWord : `${unitWord} and ${placeWord.toLowerCase()}`, name: 'Name', bib: 'Bib', pb: 'Personal best' }[v]}
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
                <DropdownMenu.Separator className="my-1 h-px bg-border" />
                {canManage && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setShowNotes(!showNotes)}>
                    <NotebookPen aria-hidden className="size-4" /> {showNotes ? 'Hide the note boxes' : 'Edit notes'}
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href={links.print}>
                    <Printer aria-hidden className="size-4" /> Print this start list (PDF)
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href={links.printAll}>
                    <Printer aria-hidden className="size-4" /> Print all start lists
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <a href={links.scoreboard} target="_blank" rel="noopener">
                    <Monitor aria-hidden className="size-4" /> Open the scoreboard
                  </a>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={MENU_ITEM}>
                  <Link href={links.results}>
                    <Trophy aria-hidden className="size-4" /> Go to the results
                  </Link>
                </DropdownMenu.Item>
                {canManage && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={() => run(() => setEventHidden(competitionId, event.id, !event.hidden))}>
                    {event.hidden ? <Eye aria-hidden className="size-4" /> : <EyeOff aria-hidden className="size-4" />}
                    {event.hidden ? 'Show this event to the public' : 'Hide this event from the public'}
                  </DropdownMenu.Item>
                )}
                {lanesOpen && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setAsking('clear')}>
                    <ListX aria-hidden className="size-4" /> Clear this start list
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      <div className="mt-3 flex min-h-11 items-start justify-between gap-4">
        <p className="max-w-[65ch] text-[15px] text-muted-foreground">
          {!canManage ? (
            'You can look at this start list. Only the organizer changes it.'
          ) : hasResults ? (
            <>
              Results have been entered, so {heatColumn ? `${unitWord.toLowerCase()}s and ` : ''}
              {placeWord === 'Lane' ? 'lanes are' : heatColumn ? 'the order are' : 'the order is'} locked.{' '}
              <Link href={links.results} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                See the results.
              </Link>
            </>
          ) : unplaced.length > 0 ? (
            `${unplaced.length} entered ${unplaced.length === 1 ? `${one} is` : `${many} are`} not on this list.${previous ? '' : soFar ? ' Anyone who missed an earlier event stays off.' : ` Press Add ${many} to put them in.`}`
          ) : (
            `Everyone entered is on this list.`
          )}
        </p>
        <SaveNote saving={saving} note={note} />
      </div>

      <div className="@container mt-2">
        <div className="rounded-lg border border-border border-t-[3px] border-t-sprint bg-line" style={style} {...holding(shown)}>
          <div className={cn('items-center gap-x-2 border-b border-border px-3 text-[14px] font-semibold text-night/75 @[44rem]:grid @[44rem]:py-2', canManage ? 'flex' : 'hidden', layout)}>
            {canManage && (
              <label className="flex min-h-11 items-center gap-2.5 @[44rem]:min-h-0">
                <input
                  type="checkbox"
                  className="size-5 accent-sprint-deep"
                  aria-label={`Choose all ${many}`}
                  checked={rows.length > 0 && chosen.length === rows.length}
                  ref={(el) => {
                    if (el) el.indeterminate = chosen.length > 0 && chosen.length < rows.length
                  }}
                  onChange={(e) => setTicked(new Set(e.target.checked ? rows.map((r) => r.id) : []))}
                />
                <span className="@[44rem]:hidden">Choose all</span>
              </label>
            )}
            <span aria-hidden className="hidden @[44rem]:block">{placeWord}</span>
            <span aria-hidden className="hidden @[44rem]:block">{relay ? 'Team' : 'Athlete'}</span>
            {heatColumn && <span aria-hidden className="hidden @[44rem]:block">{unitWord}</span>}
            {!relay && <span aria-hidden className="hidden @[44rem]:block">Bib</span>}
            <span aria-hidden title="Personal best before this race" className="hidden text-right @[44rem]:block">PB</span>
            <span aria-hidden title="Season best before this race" className="hidden text-right @[44rem]:block">SB</span>
            <span aria-hidden title={soFar ? 'Points from the events before this one' : previous ? `Result in the ${previous}` : 'The mark used to make the heats'} className="hidden text-right @[44rem]:block">{soFar ? 'Points so far' : previous ? `In ${previous}` : 'Seed mark'}</span>
          </div>
          <ol className="divide-y divide-border">
            {shown.map((r) => {
              const problem = [...new Set(Object.entries(errors).flatMap(([k, v]) => (k.startsWith(r.entryId) ? [v] : [])))].join(' ')
              const input = (column: 'lane' | EntryBox, saved: string, open: boolean, label: string, work: (value: string) => ReturnType<typeof savePlace>, className?: string) => (
                <input {...box(`${r.entryId}:${column}`, saved, column, () => leave(r, column, saved, work))} disabled={!open} inputMode={column === 'lane' && !shares ? 'numeric' : 'decimal'} maxLength={column === 'lane' ? (shares ? 4 : 2) : 10} aria-label={`${label} of ${r.name}`} className={cn(CONTROL, className)} />
              )
              const entryBox = (column: EntryBox) => (value: string) => saveEntryBox(roundId, r.entryId, column, value)
              return (
                <li key={r.entryId} aria-label={r.name} className={cn('grid items-center gap-x-2 gap-y-2 px-3 py-3 @[44rem]:py-2', layout, ticked.has(r.id) && 'bg-ice/60')}>
                  <div className="flex min-w-0 items-center gap-2.5 @[44rem]:contents">
                    {canManage && (
                      <label className="-my-2 -ml-3 grid size-11 shrink-0 place-items-center @[44rem]:order-1 @[44rem]:-mx-2">
                        <input type="checkbox" className="size-5 accent-sprint-deep" aria-label={`Choose ${r.name}`} checked={ticked.has(r.id)} onChange={(e) => tick(r.id, e.target.checked)} />
                      </label>
                    )}
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 @[44rem]:order-3">
                      <Avatar src={r.photo} name={r.name} className="size-9 text-[13px]" />
                      <div className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[16px] font-semibold leading-tight">
                          <Flag code={r.countryCode} />
                          <span className={cn('min-w-0 break-words', nameColor(r.sex), r.scratched && 'line-through')}>{r.name}</span>
                        </span>
                        <span className="block text-[14px] leading-snug text-muted-foreground">
                          {r.detail}
                          {r.scratched && <span className="font-semibold text-destructive"> Scratched</span>}
                          {!r.scratched && r.checkIn && <MarkText mark={r.checkIn} />}
                        </span>
                        {r.note && !showNotes && <span className="block text-[14px] text-night">Note: {r.note}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="order-last col-span-full grid grid-cols-3 gap-2 @[44rem]:contents">
                    <div className="@[44rem]:order-2">{field(r, 'lane', placeWord, String(r.position), lanesOpen, input('lane', String(r.position), lanesOpen, placeWord, (v) => savePlace(r.id, r.heatId, v), 'text-center font-display text-[18px] font-bold'))}</div>
                    {heatColumn && (
                      <label className="grid gap-0.5 text-[13px] font-medium text-muted-foreground @[44rem]:order-4">
                        <span className="@[44rem]:hidden">{unitWord}</span>
                        <select
                          aria-label={`${unitWord} of ${r.name}`}
                          value={drafts[`${r.entryId}:heat`] ?? r.heatId}
                          disabled={!lanesOpen}
                          onChange={(e) => {
                            const key = `${r.entryId}:heat`
                            const heat = e.target.value
                            type(key, heat)
                            run(() => moveToHeat([r.id], heat), { [key]: heat }, key)
                          }}
                          className={cn(CONTROL, 'px-1.5 disabled:appearance-none')}
                        >
                          {heats.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.number}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {!relay && r.athleteId && (
                      <span className="grid content-start gap-0.5 text-[13px] text-muted-foreground @[44rem]:order-5">
                        <span className="font-medium @[44rem]:sr-only">Bib</span>
                        <span className="font-display text-[18px] font-bold tabular-nums text-night @max-[44rem]:leading-[2.75rem]">{r.bib ?? '–'}</span>
                      </span>
                    )}
                    <div className="@[44rem]:order-6">{field(r, 'pb', 'Personal best', r.pb, canManage && !soFar, input('pb', r.pb, canManage && !soFar, 'Personal best', entryBox('pb'), 'text-right'))}</div>
                    <div className="@[44rem]:order-7">{field(r, 'sb', 'Season best', r.sb, canManage && !soFar, input('sb', r.sb, canManage && !soFar, 'Season best', entryBox('sb'), 'text-right'))}</div>
                    {previous || soFar ? (
                      <span className="grid content-start gap-0.5 text-[13px] text-muted-foreground @[44rem]:order-8 @[44rem]:text-right">
                        <span className="font-medium @[44rem]:hidden">{soFar ? 'Points so far' : `In ${previous}`}</span>
                        <span className="text-[16px] font-semibold tabular-nums text-night @max-[44rem]:leading-[2.75rem]">{r.through || '–'}</span>
                      </span>
                    ) : (
                      <div className="@[44rem]:order-8">{field(r, 'seed', 'Seed mark', r.seed, lanesOpen, input('seed', r.seed, lanesOpen, 'Seed mark', entryBox('seed'), 'text-right'))}</div>
                    )}
                  </div>
                  {canManage && (
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger aria-label={`More for ${r.name}`} className="grid size-11 place-items-center self-start rounded-md text-night hover:bg-ice focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 @[44rem]:order-9 @[44rem]:size-9 @[44rem]:self-center">
                        <Ellipsis aria-hidden className="size-5" />
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Portal>
                        <DropdownMenu.Content align="end" collisionPadding={8} className={MENU}>
                          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => run(() => setScratched([r.entryId], !r.scratched))}>
                            <UserX aria-hidden className="size-4" /> {r.scratched ? 'Put back in (not scratched)' : 'Scratch: will not start'}
                          </DropdownMenu.Item>
                          {lanesOpen && (
                            <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setAsking({ off: [r] })}>
                              <UserMinus aria-hidden className="size-4" /> Take off this list
                            </DropdownMenu.Item>
                          )}
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  )}
                  {showNotes && canManage && (
                    <label className="order-last col-span-full flex items-center gap-2 text-[14px] text-muted-foreground">
                      Note
                      <input {...box(`${r.entryId}:note`, r.note, 'note', () => leave(r, 'note', r.note, entryBox('note')))} maxLength={100} placeholder="Only the people running the meet see this" aria-label={`Note about ${r.name}`} className={CONTROL} />
                    </label>
                  )}
                  {problem && (
                    <p role="alert" className="order-last col-span-full text-[15px] font-medium text-destructive">
                      {problem}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {chosen.length > 0 && (
        <div role="group" aria-label={`For the ${chosen.length} chosen`} className="sticky bottom-3 z-10 mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-night px-4 py-2 text-white shadow-[0_18px_40px_-20px_rgba(12,30,48,.8)]">
          <div className="mr-auto flex items-center gap-1">
            <span role="status" className="text-[15px] font-semibold">
              {chosen.length} chosen
            </span>
            <button type="button" aria-label="Choose nobody" onClick={() => setTicked(new Set())} className="grid size-11 place-items-center rounded-md hover:bg-white/10 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-white/60">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {heatColumn && lanesOpen && (
            <Select aria-label={`Move them to a ${unitWord.toLowerCase()}`} value="" className="w-40 text-night" onChange={(e) => e.target.value && together(() => moveToHeat(chosen.map((r) => r.id), e.target.value))}>
              <option value="">Move to…</option>
              {heats.map((h) => (
                <option key={h.id} value={h.id}>
                  {unitWord} {h.number}
                </option>
              ))}
            </Select>
          )}
          <Button type="button" variant="inverse" onClick={() => together(() => setScratched(chosen.map((r) => r.entryId), !chosen.every((r) => r.scratched)))}>
            {chosen.every((r) => r.scratched) ? 'Put back in' : 'Scratch'}
          </Button>
          {lanesOpen && (
            <Button type="button" variant="inverse" onClick={() => setAsking({ off: chosen })}>
              Take off
            </Button>
          )}
        </div>
      )}

      {lanesOpen && (
        <p className="mt-3 max-w-[75ch] text-[15px] text-muted-foreground">
          Every box saves when you leave it, and Enter takes you to the next {one}. If a {placeWord === 'Lane' ? 'lane' : 'place'} is taken, the two swap.{shares && ' For two athletes in lane 2, type 2.1 and 2.2.'} PB and SB are the bests from before this race; the public sees them too.
          {!relay && (
            <>
              {' '}
              Bib numbers are changed on{' '}
              <Link href={`/competitions/${competitionId}/participants`} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                Participants and bibs
              </Link>
              .
            </>
          )}
          {!previous && !soFar && ' The seed mark decides the heats: without one, the season best or personal best is used.'}
        </p>
      )}

      {asking && (
        <Modal onClose={() => setAsking(null)}>
          {(close) =>
            asking === 'add' ? (
              <AddAthletes
                people={unplaced}
                heats={heats}
                unitWord={unitWord}
                many={many}
                previous={previous}
                entries={links.entries}
                onClose={close}
                onAdd={(ids, heat) => {
                  close()
                  run(() => addAthletes(roundId, ids, heat))
                }}
              />
            ) : asking === 'seed' ? (
              <>
                <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
                  Seed again?
                </h2>
                <p className="mb-4 mt-3 text-[16px]">A new start list replaces this one, with every change made by hand.</p>
                {seed && <SeedForm {...seed} onDone={close} />}
                <div className="mt-3 grid">
                  <Button type="button" variant="outline" onClick={close}>
                    Keep this list
                  </Button>
                </div>
              </>
            ) : asking === 'clear' ? (
              <>
                <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
                  Clear this start list?
                </h2>
                <p className="mt-3 text-[16px]">
                  Every {unitWord.toLowerCase()} of this round is emptied. The {many} stay entered, with their bibs and bests.
                </p>
                <Ask onClose={close}>
                  <Button
                    type="button"
                    onClick={() => {
                      close()
                      run(() => clearStartList(roundId))
                    }}
                  >
                    Clear it
                  </Button>
                </Ask>
              </>
            ) : (
              <>
                <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
                  Take {asking.off.length === 1 ? 'this' : `these ${asking.off.length}`} {asking.off.length === 1 ? one : many} off the list?
                </h2>
                <p className="mt-3 text-[16px]">They stay entered, so you can add them again.</p>
                <ul className="mt-3 list-disc pl-5 text-[15px]">
                  {asking.off.map((r) => (
                    <li key={r.id} className="font-medium">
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
                      together(() => takeOff(asking.off.map((r) => r.id)))
                    }}
                  >
                    Take off
                  </Button>
                </Ask>
              </>
            )
          }
        </Modal>
      )}
    </section>
  )
}

/** What the call room said about this athlete. */
const MarkText = ({ mark }: { mark: CheckMark }) =>
  mark === 'absent' ? (
    <span className="ml-1.5 whitespace-nowrap font-semibold text-destructive">
      <X aria-hidden className="inline size-3.5 align-[-2px]" strokeWidth={3} /> DNS
    </span>
  ) : (
    <span className="ml-1.5 whitespace-nowrap font-semibold text-sprint-deep">
      <Check aria-hidden className="inline size-3.5 align-[-2px]" strokeWidth={3} /> Here
    </span>
  )

/** Entered athletes who are not on the list yet, to tick. */
function AddAthletes({ people, heats, unitWord, many, previous, entries, onClose, onAdd }: { people: Unplaced[]; heats: { id: string; number: number }[]; unitWord: string; many: string; previous: string | null; entries: string; onClose: () => void; onAdd: (ids: string[], heatId: string) => void }) {
  const [picked, setPicked] = useState<string[]>([])
  const [heat, setHeat] = useState('')
  const [search, setSearch] = useState('')
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = people.filter((p) => words.every((w) => `${p.name} ${p.detail}`.toLowerCase().includes(w)))
  return (
    <>
      <h2 id="ask-title" className="text-[24px] font-extrabold italic leading-tight">
        Add {many}
      </h2>
      <p className="mt-3 text-[16px]">
        {people.length === 0
          ? 'Everyone entered in this event is already on the list.'
          : previous
            ? `Entered in this event but not through from the ${previous}. Add one only if officials let them in.`
            : 'Entered in this event but not on the list yet.'}{' '}
        <Link href={entries} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          Enter someone new
        </Link>
      </p>
      {people.length > 8 && <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or club" aria-label="Find in this list" className="mt-3" />}
      {people.length > 0 && (
        <ul className="mt-3 max-h-[40dvh] divide-y divide-border overflow-y-auto rounded-md border border-border">
          {shown.map((p) => (
            <li key={p.entryId}>
              <label className="flex min-h-12 items-center gap-3 px-3 py-1.5">
                <input type="checkbox" className="size-5 shrink-0 accent-sprint-deep" checked={picked.includes(p.entryId)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.entryId] : picked.filter((x) => x !== p.entryId))} />
                <Avatar src={p.photo} name={p.name} className="size-8 text-[13px]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-semibold leading-tight">
                    <Flag code={p.countryCode} />
                    <span className={nameColor(p.sex)}>{p.name}</span>
                  </span>
                  <span className="block text-[14px] text-muted-foreground">{p.detail}{p.checkIn && <MarkText mark={p.checkIn} />}</span>
                </span>
                <span className="text-[15px] tabular-nums text-muted-foreground">{p.mark}</span>
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-3 text-[15px] text-muted-foreground">Nobody by that name here.</li>}
        </ul>
      )}
      {people.length > 0 && heats.length > 1 && (
        <label className="mt-4 grid gap-1.5 text-[15px] font-semibold">
          {unitWord}
          <Select value={heat} onChange={(e) => setHeat(e.target.value)}>
            <option value="">Wherever there is most room</option>
            {heats.map((h) => (
              <option key={h.id} value={h.id}>
                {unitWord} {h.number}
              </option>
            ))}
          </Select>
        </label>
      )}
      <Ask onClose={onClose}>
        {people.length > 0 && (
          <Button type="button" disabled={picked.length === 0} onClick={() => onAdd(picked, heat)}>
            {picked.length ? `Add ${picked.length}` : 'Add'}
          </Button>
        )}
      </Ask>
    </>
  )
}
