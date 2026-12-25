import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { DetailsProvider, DetailsSection, SettingRow, SwitchSetting } from '@/components/competitions/details-fields'
import { RegistrationBoard } from '@/components/competitions/registration-board'
import { PageHeading } from '@/components/site/page-heading'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime, registrationWindow, zoneName } from '@/lib/competitions'
import { compareEvents } from '@/lib/events'
import { formatMark } from '@/lib/results'

export const metadata: Metadata = { title: 'Registration — EdgeTime' }

/** How athletes and coaches sign up: what the meet asks them, and each event's switch, places and entry standard. */
export default async function RegistrationPage({ params }: PageProps<'/competitions/[id]/registration'>) {
  const { id } = await params
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/registration`)
  if (!canManage) notFound()

  const [{ data: d }, { data: eventRows }] = await Promise.all([
    supabase.from('competitions').select('entries_close_at, ask_pb, ask_sb, ask_seed, accept_automatically').eq('id', c.id).maybeSingle(),
    supabase
      .from('competition_events')
      .select(
        'id, event_code, sex, hidden, entries_open, max_entries, entry_standard, age_groups(name, sort_order), event_definitions(name, category, sort_order, result_type, road_race_profile), entries(status), registrations(status)',
      )
      .eq('competition_id', c.id),
  ])
  if (!d) notFound()
  const { closesAt, open, closedText } = registrationWindow({ ...c, entries_close_at: d.entries_close_at })
  const rows = [...(eventRows ?? [])].sort(compareEvents).flatMap((e) => {
    const def = e.event_definitions
    if (!def) return []
    return [
      {
        id: e.id,
        name: def.name,
        sex: e.sex,
        age: e.age_groups?.name ?? null,
        hidden: e.hidden,
        kind: def.result_type,
        relay: def.category === 'relay',
        entered: e.entries.filter((x) => x.status === 'entered').length,
        waiting: e.registrations.filter((x) => x.status === 'pending').length,
        open: e.entries_open,
        max: e.max_entries === null ? '' : String(e.max_entries),
        standard: e.entry_standard === null ? '' : formatMark(e.entry_standard, def.result_type, { exact: !def.road_race_profile, road: def.road_race_profile }),
      },
    ]
  })
  const link = 'font-medium text-sprint-deep underline-offset-4 hover:underline'

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className={link}>
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="registration" staff={isStaff} manage={canManage} />

      <p className={`mt-8 max-w-[65ch] border-l-4 py-1 pl-4 text-[17px] text-night ${open ? 'border-sprint' : 'border-amber'}`}>
        {c.status === 'draft'
          ? 'Nobody can sign up yet: the meet is still a draft.'
          : (closedText ?? `Open until ${formatCompetitionDay(closesAt, c.timezone)}, ${formatCompetitionTime(closesAt, c.timezone)} (${zoneName(c.timezone)}).`)}{' '}
        <Link href={`/competitions/${c.id}/details`} className={link}>
          Change the closing day or switch registration off
        </Link>
      </p>

      <div className="mt-10 grid gap-10">
        <DetailsProvider
          id={c.id}
          initial={{ askPb: d.ask_pb ? 'on' : '', askSb: d.ask_sb ? 'on' : '', askSeed: d.ask_seed ? 'on' : '', autoAccept: d.accept_automatically ? 'on' : '' }}
          canEdit
        >
          <DetailsSection
            id="sign-up"
            title="Signing up"
            description="Marks an athlete or coach can fill in for each event. They may leave them empty. Once accepted, the marks go to the start lists, where you can change them."
          >
            <SettingRow label="Personal best" htmlFor="askPb" hint="The athlete’s best ever.">
              <SwitchSetting name="askPb" on="Asked" off="Not asked" />
            </SettingRow>
            <SettingRow label="Season best" htmlFor="askSb" hint="The athlete’s best this year.">
              <SwitchSetting name="askSb" on="Asked" off="Not asked" />
            </SettingRow>
            <SettingRow label="Seed mark" htmlFor="askSeed" hint="What they expect to do. It decides heats and lanes before their bests do.">
              <SwitchSetting name="askSeed" on="Asked" off="Not asked" />
            </SettingRow>
            <SettingRow
              label="Accept requests"
              htmlFor="autoAccept"
              hint="By itself: whoever fits the event and meets its entry standard is entered at once. The others still wait for you on the Entries page. Requests already waiting stay there."
            >
              <SwitchSetting name="autoAccept" on="By itself" off="You accept or decline each one" />
            </SettingRow>
          </DetailsSection>
        </DetailsProvider>

        <section aria-labelledby="events-title">
          <h3 id="events-title" className="text-[22px] font-bold italic leading-tight text-night">
            Each event
          </h3>
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
            A closed or full event takes no more requests. You can still add athletes yourself on the Entries page. An athlete below the entry standard can still ask, and you see it marked. Events with a standard always ask for a best.
          </p>
          {rows.length === 0 ? (
            <p className="mt-6 text-muted-foreground">
              No events yet.{' '}
              <Link href={`/competitions/${c.id}/events`} className={link}>
                Add events first.
              </Link>
            </p>
          ) : (
            <RegistrationBoard rows={rows} />
          )}
        </section>
      </div>
    </main>
  )
}
