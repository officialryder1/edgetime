import type { Metadata } from 'next'
import Link from 'next/link'
import { copySetup } from '@/app/(app)/competitions/program-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { type BoardEvent, EventsBoard } from '@/components/competitions/events-board'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { loadCompetition } from '@/lib/competition-access'
import { PROFILES, sportOf } from '@/lib/competitions'
import { compareEvents, fitsSetting, isSex, ROUND_LABEL, roundOrder } from '@/lib/events'

export const metadata: Metadata = { title: 'Events — EdgeTime' }


const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'event-removed': { tone: 'success', text: 'Event removed, with its rounds.' },
  'event-hidden': { tone: 'success', text: 'Event hidden from the public.' },
  'event-shown': { tone: 'success', text: 'Event is visible to the public again.' },
  'template-copied': { tone: 'success', text: 'Copied. Check the events and the schedule, then add or remove what changed this year.' },
  'template-not-empty': { tone: 'error', text: 'This competition already has events or age groups, so nothing was copied.' },
  'pick-template': { tone: 'error', text: 'Choose a competition to copy from.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

export default async function EventsPage({ params, searchParams }: PageProps<'/competitions/[id]/events'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/events`)

  const [{ data: ageGroups }, { data: events }, { data: catalogue }] = await Promise.all([
    supabase.from('age_groups').select('id, name, min_age, max_age, sort_order').eq('competition_id', c.id).order('sort_order'),
    supabase
      .from('competition_events')
      .select('id, event_code, sex, hidden, hurdle_cm, implement_g, race_label, age_group_id, age_groups(sort_order), event_definitions(category, sort_order), event_rounds(kind, part, starts_at), entries(count), registrations(status)')
      .eq('competition_id', c.id),
    supabase.from('event_definitions').select('code, name, category, uses_lanes, road_race_profile, only_sex, sport, discipline').order('sort_order'),
  ])

  const rows: BoardEvent[] = [...(events ?? [])].sort(compareEvents).map((e) => {
    const rounds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind) - roundOrder(b.kind))
    return {
      id: e.id,
      code: e.event_code,
      sex: e.sex,
      ageGroupId: e.age_group_id,
      hidden: e.hidden,
      size: e.hurdle_cm ?? e.implement_g,
      raceLabel: e.race_label,
      rounds: rounds.filter((r) => r.part === null).map((r) => ROUND_LABEL[r.kind]).join(', '),
      planned: rounds.filter((r) => r.part === null).length > 1 || rounds.some((r) => r.starts_at),
      entries: e.entries[0]?.count ?? 0,
      waiting: e.registrations.filter((r) => r.status === 'pending').length,
    }
  })
  // A meet offers its own sport's events, a road race only the road ones, an indoor or outdoor meet only those that fit, plus any other it already has.
  const inMeet = new Set(rows.map((r) => r.code))
  const sport = sportOf(c.profile)
  const soon = PROFILES.find((p) => p.value === c.profile && p.soon)
  const offered = (catalogue ?? []).filter((d) => inMeet.has(d.code) || (!soon && d.sport === sport && (c.profile !== 'road_race' || d.road_race_profile) && (c.profile !== 'track_and_field' || fitsSetting(d.code, c.indoor))))
  // "Use as template": offered while this meet is still empty, from the organization's other meets that have events.
  const empty = rows.length === 0 && (ageGroups ?? []).length === 0
  const { data: templates } =
    canManage && empty && !soon
      ? await supabase
          .from('competitions')
          .select('id, name, starts_at, competition_events!inner(id)')
          .eq('organization_id', org.id)
          .neq('id', c.id)
          .eq('indoor', c.indoor)
          .in('profile', PROFILES.map((p) => p.value).filter((p) => sportOf(p) === sport))
          .order('starts_at', { ascending: false })
          .limit(1, { foreignTable: 'competition_events' })
      : { data: [] }
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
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
      <CompetitionTabs id={c.id} current="events" staff={isStaff} manage={canManage} />

      {templates && templates.length > 0 && (
        <section aria-labelledby="template" className="mt-10 rounded-md border-2 border-sprint/40 bg-ice/60 p-5">
          <h2 id="template" className="text-[20px] font-bold italic text-night">
            Start from a past competition
          </h2>
          <p className="mt-1 max-w-[60ch] text-[15px] text-muted-foreground">
            Copies its age groups, the day ages count on, its events, rounds and schedule (moved to this competition&apos;s
            dates) and its points table. Athletes, entries, teams and results are not copied.
          </p>
          <form action={copySetup} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <input type="hidden" name="competition_id" value={c.id} />
            <div className="grid min-w-0 flex-1 gap-1.5">
              <label htmlFor="from" className="text-[15px] font-semibold text-night">
                Copy from
              </label>
              <Select id="from" name="from" defaultValue={templates[0]!.id}>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" size="lg">
              Copy the setup
            </Button>
          </form>
        </section>
      )}

      {soon && (
        <p className="mt-10 max-w-[60ch] text-[17px] text-night">
          <strong className="font-semibold">Coming soon.</strong> You can&apos;t add {soon.value === 'crossfit' ? soon.label : soon.label.toLowerCase()} events yet.{' '}
          {canManage && (
            <>
              Is this an athletics meet?{' '}
              <Link href={`/competitions/${c.id}/details`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                Change the event type in Details.
              </Link>
            </>
          )}
        </p>
      )}
      {c.profile === 'track_and_field' && canManage && (
        <p className="mt-8 max-w-[60ch] text-[16px] text-muted-foreground">
          This is an <strong className="font-semibold text-night">{c.indoor ? 'indoor' : 'outdoor'}</strong> meet, so you can add {c.indoor ? 'indoor' : 'outdoor'} events.{' '}
          <Link href={`/competitions/${c.id}/details`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Change it in Details.
          </Link>
        </p>
      )}
      {(!soon || rows.length > 0) && (
      <EventsBoard
        competitionId={c.id}
        catalogue={offered}
        ages={(ageGroups ?? []).map((g) => ({
          id: g.id,
          name: g.name,
          ages: { min_age: g.min_age, max_age: g.max_age },
        }))}
        events={rows}
        canManage={canManage}
        initialSex={typeof query.g === 'string' && isSex(query.g) ? query.g : 'men'}
        initialView={query.view === 'meet' ? 'meet' : 'all'}
      />
      )}
    </main>
  )
}
