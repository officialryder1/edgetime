import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { clearStartList, removeFromStartList } from '@/app/(app)/competitions/start-list-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { AddToStartListForm, MoveForm, SeedForm, type Unit } from '@/components/competitions/start-list-forms'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { listName } from '@/lib/athletes'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'
import { ROUND_LABEL, categoryOrder, eventFor, roundOrder } from '@/lib/events'
import { suggestHeats } from '@/lib/seeding'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Start lists — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  cleared: { tone: 'success', text: 'Start list cleared.' },
  removed: { tone: 'success', text: 'Taken off the start list. The entry itself stays.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

const SEX_ORDER = { women: 0, men: 1, mixed: 2 } as const
const FIELD = new Set(['jump', 'throw', 'combined'])

export default async function StartListsPage({ params, searchParams }: PageProps<'/competitions/[id]/start-lists'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage } = await loadCompetition(id, `/competitions/${id}/start-lists`)
  if (!canManage) notFound()

  const { data: eventRows } = await supabase
    .from('competition_events')
    .select(
      'id, sex, age_groups(name, sort_order), event_definitions(name, category, sort_order, uses_lanes, result_type), event_rounds(id, kind, starts_at)',
    )
    .eq('competition_id', c.id)

  // Every round, in the order the day runs: by start time, then by programme order.
  const rounds = (eventRows ?? [])
    .flatMap((e) => {
      const def = e.event_definitions
      if (!def) return []
      const first = Math.min(...e.event_rounds.map((r) => roundOrder(r.kind)))
      const kinds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind) - roundOrder(b.kind))
      return e.event_rounds.map((r) => ({
        id: r.id,
        kind: r.kind,
        startsAt: r.starts_at,
        eventId: e.id,
        label: `${def.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
        def,
        isFirst: roundOrder(r.kind) === first,
        previous: kinds.filter((k) => roundOrder(k.kind) < roundOrder(r.kind)).at(-1)?.kind ?? null,
        order: [categoryOrder(def.category), def.sort_order, e.age_groups?.sort_order ?? -1, SEX_ORDER[e.sex], roundOrder(r.kind)],
      }))
    })
    .sort((a, b) => {
      if (a.startsAt && b.startsAt && a.startsAt !== b.startsAt) return a.startsAt.localeCompare(b.startsAt)
      if (a.startsAt && !b.startsAt) return -1
      if (!a.startsAt && b.startsAt) return 1
      for (let i = 0; i < a.order.length; i++) if (a.order[i] !== b.order[i]) return a.order[i]! - b.order[i]!
      return 0
    })

  const ids = rounds.map((r) => r.id)
  const { data: placedRows } = ids.length
    ? await supabase.from('heat_assignments').select('event_round_id').in('event_round_id', ids)
    : { data: [] }
  const placedCount = new Map<string, number>()
  for (const p of placedRows ?? []) placedCount.set(p.event_round_id, (placedCount.get(p.event_round_id) ?? 0) + 1)

  const selected = rounds.find((r) => r.id === query.round) ?? rounds[0]
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  const header = (
    <>
      <p className="mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="start-lists" manage={canManage} />
    </>
  )

  if (!selected) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
        {header}
        <p className="mt-10 max-w-[60ch] text-muted-foreground">
          There are no events yet.{' '}
          <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Add events first.
          </Link>
        </p>
      </main>
    )
  }

  const when = (iso: string | null) => (iso ? `${formatCompetitionDay(iso, c.timezone)}, ${formatCompetitionTime(iso, c.timezone)}` : 'Time not set')
  const shortWhen = (iso: string | null) => (iso ? formatCompetitionTime(iso, c.timezone) : 'No time')
  const usesLanes = selected.def.uses_lanes
  const unit: Unit = FIELD.has(selected.def.category) ? 'group' : 'heat'
  const unitWord = unit === 'heat' ? 'Heat' : 'Group'
  const placeWord = usesLanes ? 'Lane' : 'Order'
  const isRelay = selected.def.category === 'relay'

  const [{ data: heatRows }, { data: entries }, { data: bibs }] = await Promise.all([
    supabase
      .from('heats')
      .select('id, number, lanes, heat_assignments(id, position, entry_id)')
      .eq('event_round_id', selected.id)
      .order('number'),
    supabase
      .from('entries')
      .select('id, status, entry_mark, athlete_id, athletes(first_name, last_name, clubs(name, short_name))')
      .eq('competition_event_id', selected.eventId),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
  ])

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const entryOf = new Map((entries ?? []).flatMap((e) => (e.athletes ? [[e.id, { ...e, athlete: e.athletes }] as const] : [])))
  const heats = (heatRows ?? []).map((h) => ({
    ...h,
    rows: [...h.heat_assignments].sort((a, b) => a.position - b.position).flatMap((a) => {
      const e = entryOf.get(a.entry_id)
      return e ? [{ ...a, entry: e, name: listName(e.athlete.first_name, e.athlete.last_name) }] : []
    }),
  }))
  const placed = new Set(heats.flatMap((h) => h.rows.map((r) => r.entry_id)))
  const entered = (entries ?? []).filter((e) => e.status === 'entered')
  const scratched = (entries ?? []).length - entered.length
  const notPlaced = entered
    .filter((e) => !placed.has(e.id) && e.athletes)
    .map((e) => ({
      id: e.id,
      label: `${listName(e.athletes!.first_name, e.athletes!.last_name)}${e.entry_mark ? ` (${e.entry_mark})` : ''}`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
  const heatOptions = heats.map((h) => ({ id: h.id, number: h.number }))
  const hasList = heats.length > 0
  const defaultLaneDraw = selected.kind === 'final' || selected.kind === 'final_b' ? 'ranked' : 'lot'
  const roundLink = (roundId: string) => `/competitions/${c.id}/start-lists?round=${roundId}`

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {header}

      <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
        {/* Round picker: the day's running order on wide screens, a menu on phones. */}
        <nav aria-label="Rounds" className="hidden lg:block">
          <ul className="sticky top-6 grid max-h-[calc(100vh-3rem)] gap-0.5 overflow-y-auto pr-1">
            {rounds.map((r) => {
              const active = r.id === selected.id
              const n = placedCount.get(r.id) ?? 0
              return (
                <li key={r.id}>
                  <Link
                    href={roundLink(r.id)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'grid grid-cols-[3rem_minmax(0,1fr)_auto] items-baseline gap-2 rounded-sm border-l-[3px] px-3 py-2 text-[15px] transition-colors',
                      active ? 'border-sprint bg-ice text-night' : 'border-transparent text-muted-foreground hover:bg-ice/50 hover:text-night',
                    )}
                  >
                    <span className="font-display font-semibold tabular-nums">{shortWhen(r.startsAt)}</span>
                    <span className="min-w-0">
                      <span className={cn('block', active && 'font-semibold')}>{r.label}</span>
                      <span className="block text-sm">{ROUND_LABEL[r.kind]}</span>
                    </span>
                    <span className="font-display font-semibold tabular-nums">{n > 0 ? n : '—'}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <form className="flex items-end gap-3 lg:hidden" action={`/competitions/${c.id}/start-lists`}>
          <div className="grid min-w-0 flex-1 gap-1.5">
            <label htmlFor="round" className="text-[15px] font-semibold text-night">
              Round
            </label>
            <Select id="round" name="round" defaultValue={selected.id}>
              {rounds.map((r) => (
                <option key={r.id} value={r.id}>
                  {shortWhen(r.startsAt)} {r.label}, {ROUND_LABEL[r.kind]}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" variant="outline">
            Show
          </Button>
        </form>

        <div className="min-w-0">
          <h2 className="border-b-2 border-sprint pb-2 text-[24px] font-bold italic leading-tight">
            {selected.label}
            <span className="block text-[16px] font-semibold not-italic text-muted-foreground">
              {ROUND_LABEL[selected.kind]}, {when(selected.startsAt)}
            </span>
          </h2>

          {isRelay ? (
            <p className="mt-4 max-w-[60ch] text-muted-foreground">Relays take teams rather than single athletes. Relay teams come in a later update.</p>
          ) : !selected.isFirst && !hasList ? (
            <p className="mt-4 max-w-[60ch] text-muted-foreground">
              This round fills from the results of the {selected.previous ? ROUND_LABEL[selected.previous].toLowerCase() : 'earlier round'}. Results
              entry comes in the next update.
            </p>
          ) : !hasList ? (
            entered.length === 0 ? (
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                Nobody is entered yet.{' '}
                <Link href={`/competitions/${c.id}/entries?event=${selected.eventId}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Enter athletes in this event.
                </Link>
              </p>
            ) : (
              <section aria-labelledby="seed" className="mt-6">
                <h3 id="seed" className="text-[20px] font-bold italic text-night">
                  Seed the start list
                </h3>
                <p className="mb-5 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                  {entered.length} {entered.length === 1 ? 'athlete is' : 'athletes are'} entered
                  {scratched > 0 && `; ${scratched} scratched ${scratched === 1 ? 'is' : 'are'} left out`}. Athletes are ranked by entry
                  mark and spread across {unit === 'heat' ? 'heats' : 'groups'} so each is equally strong; those without a mark are drawn by lot.
                  {usesLanes
                    ? ' With “Best in lanes 3–6” the four fastest of each heat are drawn into the middle lanes, as in a final.'
                    : ` The ${unit === 'heat' ? 'running' : 'competing'} order is drawn by lot.`}
                </p>
                <SeedForm
                  competitionId={c.id}
                  roundId={selected.id}
                  usesLanes={usesLanes}
                  unit={unit}
                  defaultHeats={suggestHeats(entered.length, usesLanes ? 8 : null)}
                  defaultLaneDraw={defaultLaneDraw}
                  submitLabel="Seed start list"
                />
              </section>
            )
          ) : (
            <>
              {heats.map((h) => (
                <section key={h.id} aria-labelledby={`heat-${h.number}`} className="mt-8">
                  <h3 id={`heat-${h.number}`} className="flex items-baseline gap-3 text-[20px] font-bold italic text-night">
                    {unitWord} {h.number}
                    <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">
                      {h.rows.length} {h.rows.length === 1 ? 'athlete' : 'athletes'}
                      {h.lanes ? `, ${h.lanes} lanes` : ''}
                    </span>
                  </h3>
                  <ol className="mt-3 divide-y divide-border border-y border-border">
                    {h.rows.map((r) => {
                      const out = r.entry.status === 'scratched'
                      const bib = bibOf.get(r.entry.athlete_id)
                      return (
                        <li
                          key={r.id}
                          className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 gap-y-2 py-3 sm:grid-cols-[3rem_3.5rem_minmax(0,1fr)_4.5rem_auto_auto] sm:items-center"
                        >
                          <span
                            aria-label={`${placeWord} ${r.position}`}
                            className="flex h-11 w-11 items-center justify-center rounded-sm bg-night font-display text-[22px] font-bold tabular-nums text-white"
                          >
                            {r.position}
                          </span>
                          <span className="hidden font-display text-[18px] font-bold tabular-nums text-night sm:block">
                            {bib ?? <span className="text-muted-foreground">—</span>}
                          </span>
                          <span className="min-w-0">
                            <span className={cn('block truncate font-semibold', out ? 'text-muted-foreground line-through' : 'text-night')}>
                              {r.name}
                            </span>
                            <span className="block truncate text-[15px] text-muted-foreground">
                              <span className="sm:hidden">{bib ? `Bib ${bib}, ` : ''}</span>
                              {r.entry.athlete.clubs?.name ?? 'No club'}
                              <span className="sm:hidden">, {r.entry.entry_mark ?? 'no mark'}</span>
                              {out && <span className="ml-2 font-semibold text-destructive">Scratched</span>}
                            </span>
                          </span>
                          <span className="hidden text-[15px] tabular-nums text-muted-foreground sm:block">
                            {r.entry.entry_mark ?? 'No mark'}
                          </span>
                          <div className="col-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 sm:contents">
                            <MoveForm
                              competitionId={c.id}
                              id={r.id}
                              heats={heatOptions}
                              heatId={h.id}
                              position={r.position}
                              usesLanes={usesLanes}
                              unit={unit}
                              label={r.name}
                            />
                            <ConfirmAction
                              action={removeFromStartList}
                              fields={{ id: r.id, competition_id: c.id, round_id: selected.id }}
                              label="Take off"
                              question="Take off?"
                              confirmLabel="Yes, take off"
                              pendingLabel="Taking off…"
                              summary={`${r.name} from ${unitWord.toLowerCase()} ${h.number}`}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </section>
              ))}
              <p className="mt-3 text-sm text-muted-foreground">
                To move an athlete, change the {heats.length > 1 ? `${unitWord.toLowerCase()} or ` : ''}
                {placeWord.toLowerCase()} and press Move. If the place is taken, the two athletes swap.
              </p>

              {selected.isFirst && notPlaced.length > 0 && (
                <section aria-labelledby="late" className="mt-12">
                  <h3 id="late" className="text-[20px] font-bold italic text-night">
                    Entered but not on the start list
                  </h3>
                  <p className="mb-4 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                    {notPlaced.length} {notPlaced.length === 1 ? 'athlete' : 'athletes'}, usually late entries.{' '}
                    {usesLanes ? 'Each goes into the free lane nearest the middle.' : 'Each goes to the end of the order.'}
                  </p>
                  <AddToStartListForm competitionId={c.id} roundId={selected.id} candidates={notPlaced} heats={heatOptions} unit={unit} />
                </section>
              )}

              {selected.isFirst && (
                <details className="group mt-12 rounded-md border border-border p-5">
                  <summary className="cursor-pointer text-[17px] font-bold italic text-night marker:text-sprint-deep">Seed again</summary>
                  <p className="mb-5 mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
                    Replaces this start list, including any changes made by hand, with a new seeding of the {entered.length} entered{' '}
                    {entered.length === 1 ? 'athlete' : 'athletes'}.
                  </p>
                  <SeedForm
                    competitionId={c.id}
                    roundId={selected.id}
                    usesLanes={usesLanes}
                    unit={unit}
                    defaultHeats={heats.length}
                    defaultLaneDraw={defaultLaneDraw}
                    defaultLanes={heats[0]?.lanes ?? 8}
                    submitLabel="Seed again"
                  />
                </details>
              )}
              <div className="mt-6">
                <ConfirmAction
                  action={clearStartList}
                  fields={{ competition_id: c.id, round_id: selected.id }}
                  label="Clear this start list"
                  question="Clear it?"
                  confirmLabel="Yes, clear it"
                  pendingLabel="Clearing…"
                  summary={`the start list of ${selected.label}, ${ROUND_LABEL[selected.kind]}`}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
