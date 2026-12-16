import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { RoundPicker } from '@/components/competitions/round-picker'
import { HeatBoard } from '@/components/results/heat-board'
import { buttonVariants } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { LiveRefresh } from '@/components/ui/live-refresh'
import { bannerUrl } from '@/lib/banners'
import { formatCompetitionDay, formatCompetitionTime, utcToLocal, zoneName } from '@/lib/competitions'
import { CATEGORY_LABEL, ROUND_LABEL, SEX_LABEL, advanceRule, bornIn, categoryOrder, roundAdvances, roundOrder } from '@/lib/events'
import { buildBoard, roundState } from '@/lib/results-board'
import type { ResultKind } from '@/lib/results'
import { loadRounds, unitOf } from '@/lib/rounds'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The competition, if this visitor may see it: published by a verified organization, or a draft of their own. */
const loadPublicCompetition = cache(async (id: string) => {
  if (!UUID.test(id)) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('competitions')
    .select('id, name, status, starts_at, ends_at, entries_close_at, timezone, venue_name, city, country_code, banner_path, published_at, organizations(name)')
    .eq('id', id)
    .maybeSingle()
  return data ? { supabase, competition: data } : null
})

export async function generateMetadata({ params }: PageProps<'/results/[id]'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) return { title: 'Results — EdgeTime' }
  const c = loaded.competition
  return {
    title: `${c.name}: results — EdgeTime`,
    description: `Start lists and results of ${c.name}${c.city ? `, ${c.city}` : ''}.`,
    robots: c.status === 'draft' ? { index: false } : undefined,
  }
}

const STATE_ASIDE = { none: '', 'start-list': '', live: 'Live', official: 'Official' } as const

export default async function PublicResultsPage({ params, searchParams }: PageProps<'/results/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const loaded = await loadPublicCompetition(id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const tz = c.timezone

  const [rounds, { data: progressRows }, { data: eventRows }] = await Promise.all([
    loadRounds(supabase, c.id),
    supabase.rpc('public_round_progress', { p_competition: c.id }),
    supabase
      .from('competition_events')
      .select('id, sex, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order), event_rounds(kind, starts_at)')
      .eq('competition_id', c.id),
  ])
  const progress = new Map((progressRows ?? []).map((p) => [p.event_round_id, p]))
  // Rounds with a start list; until then a round has nothing to show.
  const shown = rounds.filter((r) => roundState(progress.get(r.id)) !== 'none')
  const live = shown.find((r) => roundState(progress.get(r.id)) === 'live')
  const selected = shown.find((r) => r.id === query.round) ?? live ?? shown[0]

  const days = formatCompetitionDay(c.starts_at, tz)
  const lastDay = formatCompetitionDay(c.ends_at, tz)
  const place = [c.venue_name, c.city].filter(Boolean).join(', ')
  const renderedAt = new Date().toISOString()
  const closesAt = c.entries_close_at ?? c.starts_at
  const registrationOpen = c.status === 'published' && new Date(renderedAt) < new Date(closesAt)
  const year = Number(utcToLocal(c.starts_at, tz).date.slice(0, 4))

  // The programme: every event, who may enter it and when it starts, grouped as a programme reads.
  const events = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
    .sort(
      (a, b) =>
        categoryOrder(a.def.category) - categoryOrder(b.def.category) ||
        a.def.sort_order - b.def.sort_order ||
        (a.age_groups?.sort_order ?? -1) - (b.age_groups?.sort_order ?? -1) ||
        a.sex.localeCompare(b.sex),
    )
  const groups = Map.groupBy(events, (e) => e.def.category)
  const eventsSection = events.length > 0 && (
    <section aria-labelledby="events" className="mt-12">
      <h2 id="events" className="flex items-baseline justify-between border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
        Events
        <span className="text-[15px] font-semibold not-italic text-muted-foreground tabular-nums">{events.length}</span>
      </h2>
      <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
        Each event is for one gender and age group. Age counts on 31 December {year}, as World Athletics rules set it.
      </p>
      {[...groups].map(([category, list]) => (
        <div key={category} className="mt-6">
          <h3 className="text-[15px] font-semibold text-night/70">{CATEGORY_LABEL[category]}</h3>
          <ul className="mt-1 divide-y divide-border border-y border-border">
            {list.map((e) => {
              const rounds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind) - roundOrder(b.kind))
              const start = rounds.map((r) => r.starts_at).filter((t): t is string => !!t).sort()[0]
              return (
                <li key={e.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] sm:items-baseline">
                  <span className="text-[17px] font-bold text-night">{e.def.name}</span>
                  <span className="text-[15px] text-night">
                    <span className="font-semibold">{SEX_LABEL[e.sex]}</span>, {e.age_groups?.name ?? 'all ages'}
                    {e.age_groups && <span className="block text-muted-foreground">{bornIn(e.age_groups.min_age, e.age_groups.max_age, year)}</span>}
                  </span>
                  <span className="text-[15px] text-muted-foreground">
                    {rounds.length > 0 ? rounds.map((r) => ROUND_LABEL[r.kind]).join(', ') : 'Rounds not set yet'}
                    {start && <span className="block">Starts {formatCompetitionDay(start, tz)}, {formatCompetitionTime(start, tz)}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )

  let board = null
  if (selected) {
    const kind = selected.def.result_type as ResultKind
    const isJump = selected.def.category === 'jump'
    const { data: rows } = await supabase.rpc('public_round_heats', { p_round: selected.id })
    const heats = buildBoard(rows ?? [], kind, selected.advanceByPlace, selected.advanceByTime)
    const unitWord = unitOf(selected) === 'heat' ? 'Heat' : 'Group'
    const state = roundState(progress.get(selected.id))
    const rule = roundAdvances(selected.kind) ? advanceRule(selected.advanceByPlace, selected.advanceByTime) : null
    // Refresh while results may still arrive: from the morning of the first day to the evening of the last.
    const now = new Date(renderedAt).getTime()
    const during = now >= new Date(c.starts_at).getTime() - 12 * 3600_000 && now <= new Date(c.ends_at).getTime() + 12 * 3600_000
    board = (
      <div className="min-w-0">
        <div className="border-b-2 border-sprint pb-3">
          <h2 className="text-[28px] font-extrabold italic leading-tight text-night sm:text-[32px]">{selected.label}</h2>
          <p className="mt-1 text-[16px] font-semibold text-night/80">
            {ROUND_LABEL[selected.kind]}
            {selected.startsAt && `, ${formatCompetitionDay(selected.startsAt, tz)}, ${formatCompetitionTime(selected.startsAt, tz)}`}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          {rule ? (
            <p className="text-[15px] text-muted-foreground">
              Through to the next round: {rule}. Q on place in each {unitWord.toLowerCase()}, q on {kind === 'time' ? 'time' : 'mark'}.
            </p>
          ) : (
            <span />
          )}
          {state !== 'official' && during && <LiveRefresh renderedAt={renderedAt} timeZone={tz} />}
        </div>
        <div className="mt-6 grid gap-6">
          {heats.map((h) => (
            <HeatBoard
              key={h.id}
              heat={h}
              unitWord={unitWord}
              placeWord={selected.def.uses_lanes ? 'Lane' : 'Order'}
              kind={kind}
              road={selected.def.road_race_profile}
              athleteWind={selected.def.wind_measured && isJump}
              timeZone={tz}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {c.status === 'draft' && (
        <p className="mb-6 rounded-md border border-dashed border-night/30 bg-line px-4 py-3 text-[15px] text-night">
          Preview. This competition is a draft, so only your organization can see this page until it is published.
        </p>
      )}
      <p className="text-[15px]">
        <Link href="/results" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          All results
        </Link>
      </p>
      <header className="mt-4 overflow-hidden rounded-xl bg-night text-line">
        <div className="relative isolate flex min-h-[13rem] items-end bg-sprint-deep sm:min-h-[17rem]">
          {c.banner_path ? (
            <Image src={bannerUrl(c.banner_path)} alt="" fill priority sizes="(min-width: 1152px) 1088px, 100vw" className={cn('-z-20 object-cover', c.status === 'cancelled' && 'grayscale')} />
          ) : (
            <span
              aria-hidden="true"
              className="absolute inset-0 -z-20"
              style={{ backgroundImage: 'repeating-linear-gradient(180deg, rgb(255 255 255 / .22) 0 2px, transparent 2px 28px)' }}
            />
          )}
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/55 to-night/5" />
          <div className="w-full px-5 pb-5 pt-16 sm:px-8 sm:pb-7">
            <p className="flex items-center gap-2 text-[16px] font-semibold text-line/90">
              <Flag code={c.country_code} className="shadow-[0_0_0_1px_rgb(255_255_255/0.35)]" />
              <span>
                {days === lastDay ? days : `${days} to ${lastDay}`}
                {place && `, ${place}`}
              </span>
            </p>
            <h1 className="mt-2 max-w-[28ch] text-[34px] font-extrabold italic leading-[1.02] tracking-tight text-balance sm:text-[48px]">{c.name}</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line/15 px-5 py-4 sm:px-8">
          <p className="text-[15px] text-line/75">
            Organized by {c.organizations?.name ?? 'an EdgeTime organization'}
            {c.status === 'cancelled' && <span className="ml-3 font-bold text-amber">This competition was cancelled.</span>}
          </p>
          {registrationOpen && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <p className="text-[15px] text-line/75">
                Registration closes {formatCompetitionDay(closesAt, tz)} at {formatCompetitionTime(closesAt, tz)} ({zoneName(tz)}).
              </p>
              <Link href={`/register/${c.id}`} className={buttonVariants({ size: 'lg', variant: 'inverse' })}>
                Register
              </Link>
            </div>
          )}
        </div>
      </header>

      {registrationOpen && eventsSection}

      {selected ? (
        <div className="mt-10 grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
          <RoundPicker
            rounds={shown.map((r) => ({
              id: r.id,
              kind: r.kind,
              label: r.label,
              time: r.startsAt ? formatCompetitionTime(r.startsAt, tz) : '',
            }))}
            selectedId={selected.id}
            path={`/results/${c.id}`}
            aside={(rid) => STATE_ASIDE[roundState(progress.get(rid))]}
          />
          {board}
        </div>
      ) : (
        <p className="mt-10 max-w-[60ch] text-[17px] text-muted-foreground">
          Start lists and results appear here once the organizers publish them.
        </p>
      )}

      {!registrationOpen && eventsSection}
    </main>
  )
}
