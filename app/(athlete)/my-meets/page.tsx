import { ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { Flag } from '@/components/ui/flag'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { photoUrls } from '@/lib/photos'
import { requireViewer } from '@/lib/auth/session'
import { formatCompetitionDay } from '@/lib/competitions'
import { eventFor } from '@/lib/events'
import { buildBoard, type BoardAthlete } from '@/lib/results-board'
import { STATUS_MEANING, formatMark, formatWind, type ResultKind } from '@/lib/results'
import { overallRows } from '@/lib/combined'
import { loadRounds, unitOf, type Round } from '@/lib/rounds'
import { ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { listName, nameColor } from '@/lib/athletes'

export const metadata: Metadata = { title: 'My meets — EdgeTime' }

const STATUS = {
  pending: { text: 'Waiting for the organizer', tone: 'bg-line text-night' },
  accepted: { text: 'Entered', tone: 'bg-ice text-sprint-deep' },
  declined: { text: 'Not accepted', tone: 'bg-destructive/5 text-destructive' },
  withdrawn: { text: 'Withdrawn', tone: 'bg-line text-night' },
} as const

type Line = { round: Round; heatNumber: number; heats: number; athlete: BoardAthlete; official: boolean }

/**
 * An athlete's (or coach's) own meets: every competition they asked to enter, what the organizer decided per event,
 * and, once the meet has started, how each round went. Built from their own registrations and the public boards.
 */
export default async function MyMeetsPage() {
  const { supabase, user } = await requireViewer('/my-meets')
  const [{ data: asked }, { data: me }, { data: entries }, photos] = await Promise.all([
    supabase
      .from('registrations')
      .select(
        'id, status, note, entry_id, team_name, managed_athlete_id, competition_event_id, competitions(id, name, starts_at, ends_at, timezone, city, country_code, status), competition_events(sex, age_groups(name), event_definitions(name)), managed_athletes(first_name, last_name, sex, country_code)',
      )
      .eq('user_id', user.id)
      .order('created_at'),
    supabase.from('athlete_profiles').select('first_name, last_name, sex, country_code').eq('user_id', user.id).maybeSingle(),
    supabase.rpc('my_entries'),
    photoUrls(supabase, [user.id]),
  ])

  // Entries the organizer made directly (typed in, or one more event) have no request behind them: show them too,
  // shaped like a request. An entry the organizer scratched shows as withdrawn, whichever way it was made.
  type Row = Omit<NonNullable<typeof asked>[number], 'status'> & { status: keyof typeof STATUS; byOrganizer?: boolean }
  const scratched = new Set((entries ?? []).filter((e) => e.status === 'scratched').map((e) => e.entry_id))
  const requested = new Set((asked ?? []).map((r) => r.entry_id))
  const direct = (entries ?? []).filter((e) => !requested.has(e.entry_id))
  const [{ data: events }, { data: mine }] = direct.length
    ? await Promise.all([
        supabase
          .from('competition_events')
          .select('id, sex, age_groups(name), event_definitions(name), competitions(id, name, starts_at, ends_at, timezone, city, country_code, status)')
          .in('id', [...new Set(direct.map((e) => e.competition_event_id))]),
        supabase.from('managed_athletes').select('id, first_name, last_name, sex, country_code').eq('manager_id', user.id),
      ])
    : [{ data: [] }, { data: [] }]
  const eventById = new Map((events ?? []).map((e) => [e.id, e]))
  const athleteById = new Map((mine ?? []).map((a) => [a.id, a]))
  const regs: Row[] = [
    ...(asked ?? []).map((r) => ({ ...r, status: r.entry_id && scratched.has(r.entry_id) ? ('withdrawn' as const) : r.status })),
    ...direct.flatMap((e) => {
      const ev = eventById.get(e.competition_event_id)
      if (!ev) return []
      const m = e.managed_athlete_id ? athleteById.get(e.managed_athlete_id) : undefined
      return [
        {
          id: `entry-${e.entry_id}`,
          status: e.status === 'scratched' ? ('withdrawn' as const) : ('accepted' as const),
          note: null,
          entry_id: e.entry_id,
          team_name: null,
          managed_athlete_id: e.managed_athlete_id,
          competition_event_id: e.competition_event_id,
          competitions: ev.competitions,
          competition_events: { sex: ev.sex, age_groups: ev.age_groups, event_definitions: ev.event_definitions },
          managed_athletes: m ? { first_name: m.first_name, last_name: m.last_name, sex: m.sex, country_code: m.country_code } : null,
          byOrganizer: true,
        },
      ]
    }),
  ]

  const now = new Date()
  const meets = new Map<string, { c: NonNullable<Row['competitions']>; regs: Row[] }>()
  for (const r of regs) {
    if (!r.competitions || r.competitions.status === 'draft') continue
    const m = meets.get(r.competitions.id) ?? { c: r.competitions, regs: [] }
    m.regs.push(r)
    meets.set(r.competitions.id, m)
  }
  const all = [...meets.values()]
  const upcoming = all.filter((m) => new Date(m.c.starts_at) > now).sort((a, b) => a.c.starts_at.localeCompare(b.c.starts_at))
  const history = all.filter((m) => new Date(m.c.starts_at) <= now).sort((a, b) => b.c.starts_at.localeCompare(a.c.starts_at))

  // Results for every entry in a meet that has started, round by round, from the same public boards fans see.
  // shortcut: two calls per round of each event entered; fine for one athlete's season, move to one SQL function if a
  // coach with many athletes finds the page slow.
  const lines = new Map<string, Line[]>()
  await Promise.all(
    history.map(async ({ c, regs: rs }) => {
      const entered = rs.filter((r) => r.status === 'accepted' && r.entry_id)
      if (entered.length === 0) return
      const events = new Set(entered.map((r) => r.competition_event_id))
      const rounds = (await loadRounds(supabase, c.id)).filter((r) => events.has(r.eventId))
      await Promise.all(
        rounds.map(async (round) => {
          const [{ data: rows }, { data: bests }] = await Promise.all([
            round.overall
              ? supabase.rpc('combined_results', { p_event: round.eventId }).then(({ data }) => ({ data: overallRows(data ?? []).filter((r) => r.status !== null) }))
              : supabase.rpc('public_round_heats', { p_round: round.id }),
            supabase.rpc('round_bests', { p_round: round.id }),
          ])
          if (!rows || rows.length === 0) return
          const heats = buildBoard(rows, round.def.result_type as ResultKind, round.advanceByPlace, round.advanceByTime, {
            of: new Map((bests ?? []).map((b) => [b.entry_id, b])),
            wind: round.def.wind_measured ? (round.def.category === 'jump' ? 'athlete' : 'heat') : null,
          })
          for (const r of entered) {
            for (const h of heats) {
              const a = h.athletes.find((x) => x.entryId === r.entry_id)
              if (a) lines.set(r.id, [...(lines.get(r.id) ?? []), { round, heatNumber: h.number, heats: heats.length, athlete: a, official: h.state === 'official' || h.state === 'corrected' }])
            }
          }
        }),
      )
    }),
  )
  for (const list of lines.values()) list.sort((a, b) => a.round.order.at(-1)! - b.round.order.at(-1)!)

  // A coach entering several athletes sees whose entry each line is; an athlete entering only themself does not.
  const people = new Set(regs.map((r) => r.managed_athlete_id ?? 'me'))
  const showWho = people.size > 1 || !people.has('me')
  const who = (r: Row) =>
    r.team_name
      ? { name: r.team_name, country: null, sex: null, photo: undefined }
      : r.managed_athletes
        ? { name: listName(r.managed_athletes.first_name, r.managed_athletes.last_name), country: r.managed_athletes.country_code, sex: r.managed_athletes.sex, photo: undefined }
        : { name: me ? listName(me.first_name, me.last_name) : 'You', country: me?.country_code ?? null, sex: me?.sex, photo: photos.get(user.id) }

  const Meet = ({ c, regs: rs, past }: (typeof all)[number] & { past: boolean }) => {
    const days = formatCompetitionDay(c.starts_at, c.timezone)
    const lastDay = formatCompetitionDay(c.ends_at, c.timezone)
    return (
      <li className="py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h3 className="text-[22px] font-extrabold italic leading-tight text-night">
            {c.name}
            {c.status === 'cancelled' && <span className="ml-2 text-[15px] font-bold not-italic text-destructive">Cancelled</span>}
          </h3>
          <Link
            href={`/results/${c.id}`}
            className="crumb inline-flex items-center gap-1 text-[15px] font-semibold text-sprint-deep underline-offset-4 hover:underline"
          >
            {past ? 'All results' : 'Meet page'}
            <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2} />
          </Link>
        </div>
        <p className="mt-1 flex items-center gap-2 text-[15px] text-muted-foreground">
          <Flag code={c.country_code} />
          {days === lastDay ? days : `${days} to ${lastDay}`}
          {c.city && `, ${c.city}`}
        </p>
        <ul className="mt-4 divide-y divide-border rounded-md border border-border bg-white">
          {rs.map((r) => {
            const ev = r.competition_events
            const label = ev?.event_definitions ? `${ev.event_definitions.name}, ${eventFor(ev.sex, ev.age_groups?.name ?? null)}` : 'Event'
            const person = who(r)
            const results = lines.get(r.id) ?? []
            return (
              <li key={r.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-night"><GenderText>{label}</GenderText></p>
                    {r.byOrganizer && <p className="text-[14px] text-muted-foreground">Added by the organizer</p>}
                    {showWho && (
                      <p className="flex items-center gap-1.5 text-[15px] text-muted-foreground">
                        <Avatar src={person.photo} name={person.name} className="size-8 text-[13px]" />
                        <Flag code={person.country} />
                        <span className={nameColor(person.sex)}>{person.name}</span>
                      </p>
                    )}
                  </div>
                  {(!past || r.status !== 'accepted' || results.length === 0) && (
                    <span className={cn('rounded-full px-2.5 py-1 text-[14px] font-semibold', STATUS[r.status].tone)}>{STATUS[r.status].text}</span>
                  )}
                </div>
                {r.status === 'declined' && r.note && <p className="mt-1 text-[15px] text-muted-foreground">Organizer’s note: {r.note}</p>}
                {results.length > 0 && (
                  <ol className="mt-2 grid gap-1.5">
                    {results.map((l) => (
                      <ResultLine key={l.round.id} line={l} />
                    ))}
                  </ol>
                )}
                {past && r.status === 'accepted' && results.length === 0 && (
                  <p className="mt-1 text-[15px] text-muted-foreground">No start list or result for this event yet.</p>
                )}
              </li>
            )
          })}
        </ul>
      </li>
    )
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="My meets">
        Every meet you are in, and how it went: the ones you signed up for and the ones an organizer entered you
        in. “Waiting for the organizer” means they have not said yes yet; “Entered” means you are in.
      </PageHeading>

      {all.length === 0 ? (
        <div className="mt-10 max-w-[60ch]">
          <p className="text-[17px] text-night">You have not signed up for a meet yet.</p>
          <p className="mt-2 text-muted-foreground">
            Find one on your{' '}
            <Link href="/feed" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
              Feed
            </Link>
            , open it and press Register. It will show up here, and so will your results once you have raced.
          </p>
        </div>
      ) : (
        <>
          <section aria-labelledby="coming-up" className="mt-10">
            <h2 id="coming-up" className="flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
              Coming up
              <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{upcoming.length}</span>
            </h2>
            {upcoming.length === 0 ? (
              <p className="mt-4 text-muted-foreground">
                Nothing coming up.{' '}
                <Link href="/feed" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                  Find your next meet
                </Link>
                .
              </p>
            ) : (
              <ol className="divide-y divide-border">
                {upcoming.map((m) => (
                  <Meet key={m.c.id} {...m} past={false} />
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="history" className="mt-12">
            <h2 id="history" className="flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
              History
              <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{history.length}</span>
            </h2>
            {history.length === 0 ? (
              <p className="mt-4 text-muted-foreground">Your results appear here after your first meet.</p>
            ) : (
              <ol className="divide-y divide-border">
                {history.map((m) => (
                  <Meet key={m.c.id} {...m} past />
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </main>
  )
}

/** One round: where they ran or jumped, their place and mark, and whether it is final. Words beside every letter. */
function ResultLine({ line: { round, heatNumber, heats, athlete: a, official } }: { line: Line }) {
  const kind = round.def.result_type as ResultKind
  const unit = unitOf(round) === 'heat' ? 'heat' : 'group'
  const hasResult = a.status !== null
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[15px]">
      <span className="font-medium text-night/80">{round.name}</span>
      {!hasResult ? (
        <span className="text-muted-foreground">
          {heats > 1 ? `In ${unit} ${heatNumber}` : 'On the start list'}
          {a.position ? `, ${round.def.uses_lanes ? 'lane' : 'order'} ${a.position}` : ''}. No result yet.
        </span>
      ) : a.status === 'ok' && a.mark !== null ? (
        <>
          <span className="text-night">
            {a.place ? `${ordinal(a.place)}${heats > 1 ? ` in ${unit} ${heatNumber}` : ''}` : heats > 1 ? `${unit[0]!.toUpperCase()}${unit.slice(1)} ${heatNumber}` : ''}
          </span>
          <span className="font-display text-[18px] font-bold tabular-nums text-night">
            {formatMark(a.mark, kind, { road: round.def.road_race_profile })}
            {kind === 'points' && ' points'}
          </span>
          {a.wind !== null && <span className="text-muted-foreground">wind {formatWind(a.wind)}</span>}
          {a.best && (
            <span className="rounded bg-sprint-deep px-1.5 text-[13px] font-bold text-white">{a.best === 'PB' ? 'New personal best' : 'New season best'}</span>
          )}
          {a.qualifier && <span className="font-semibold text-sprint-deep">Through to the next round</span>}
        </>
      ) : (
        <span className="text-night">{STATUS_MEANING[a.status as Exclude<typeof a.status, 'ok' | null>]}</span>
      )}
      {hasResult && <span className="text-muted-foreground">{official ? 'Official' : 'Provisional, can still change'}</span>}
    </li>
  )
}
