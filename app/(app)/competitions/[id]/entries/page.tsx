import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { acceptAllRegistrations, decideRegistration, removeEntry, setEntryStatus } from '@/app/(app)/competitions/entry-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { AddedBy, AddEntriesForm, AddRelayTeamForm, EntryMarkEditor, RelayTeamEditor } from '@/components/competitions/entry-forms'
import { PageHeading } from '@/components/site/page-heading'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { GenderText } from '@/components/ui/gender-text'
import { RELAY_LEGS, eligibility, eventAthleteSex, listName, nameColor } from '@/lib/athletes'
import { clubNames } from '@/lib/clubs'
import { pickerAthletes } from '@/lib/entry-picker'
import { loadCompetition } from '@/lib/competition-access'
import { ageDate, ageDayLabel, compareEvents, eventFor } from '@/lib/events'
import { countryOptions } from '@/lib/orgs'
import { MARK_LABEL, standardMet, standardText } from '@/lib/registration-marks'
import { formatMark } from '@/lib/results'
import { cn } from '@/lib/utils'
import { athletePhotos, photoUrls } from '@/lib/photos'

export const metadata: Metadata = { title: 'Entries — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  scratched: { tone: 'success', text: 'Marked as scratched. The entry stays on record and can be restored.' },
  restored: { tone: 'success', text: 'Entry restored.' },
  'entry-removed': { tone: 'success', text: 'Entry removed.' },
  'request-accepted': { tone: 'success', text: 'Request accepted. The entry is made and its athletes are added to yours.' },
  'request-declined': { tone: 'success', text: 'Request declined. The athlete sees your note.' },
  team_name_taken: { tone: 'error', text: 'This relay already has a team with that name. Decline the request with a note, or rename the existing team.' },
  already_in_another_team: { tone: 'error', text: 'One of the runners is already in another team in this relay. Decline the request with a note, or change the other team first.' },
  event_full: { tone: 'error', text: 'That event has no place left. Give it more places on the Registration page, or scratch someone first.' },
  'already-decided': { tone: 'error', text: 'Someone already decided that request.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}


export default async function EntriesPage({ params, searchParams }: PageProps<'/competitions/[id]/entries'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/entries`)
  if (!isStaff) notFound()

  const { data: eventRows } = await supabase
    .from('competition_events')
    .select('id, sex, entry_standard, age_group_id, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order, result_type, road_race_profile), entries(status, athlete_id)')
    .eq('competition_id', c.id)
  const events = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
    .sort(compareEvents)
    .map((e) => ({
      ...e,
      label: `${e.def.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
      entered: e.entries.filter((x) => x.status === 'entered').length,
    }))

  const selected = events.find((e) => e.id === query.event) ?? events[0]

  // Requests to enter, waiting for a decision (registration on the public site): an athlete for themselves,
  // a coach for one of their athletes (managed_athletes), or a coach's relay team (team_name, team_members).
  // Managers only: registrations hold athletes' personal data.
  const [{ data: pending }, { data: accepted }] = canManage
    ? await Promise.all([
        supabase
          .from('registrations')
          .select('id, user_id, managed_athlete_id, competition_event_id, created_at, team_name, team_members, meet_team_id, pb, sb, seed_mark, managed_athletes(first_name, last_name, sex, date_of_birth, club, country_code)')
          .eq('competition_id', c.id)
          .eq('status', 'pending')
          .order('created_at'),
        supabase
          .from('registrations')
          .select('user_id, managed_athlete_id, team_members, managed_athletes(first_name, last_name, sex, date_of_birth, club, country_code)')
          .eq('competition_id', c.id)
          .eq('status', 'accepted'),
      ])
    : [{ data: null }, { data: null }]
  const waiting = (pending ?? []).filter((p) => !p.team_name)
  const selfIds = [...new Set((pending ?? []).filter((p) => !p.managed_athletes && !p.team_name).map((p) => p.user_id))]
  const runnerIds = [...new Set((pending ?? []).flatMap((p) => p.team_members ?? []))]
  const [{ data: requesters }, { data: runners }, { data: meetTeams }, photos] = await Promise.all([
    selfIds.length
      ? supabase.from('athlete_profiles').select('user_id, first_name, last_name, sex, date_of_birth, club, country_code').in('user_id', selfIds)
      : Promise.resolve({ data: [] }),
    runnerIds.length
      ? supabase.from('managed_athletes').select('id, first_name, last_name, sex, date_of_birth, club, country_code').in('id', runnerIds)
      : Promise.resolve({ data: [] }),
    (pending ?? []).some((p) => p.meet_team_id)
      ? supabase.from('competition_teams').select('id, name').eq('competition_id', c.id)
      : Promise.resolve({ data: [] }),
    photoUrls(supabase, selfIds),
  ])
  const meetTeamOf = new Map((meetTeams ?? []).map((t) => [t.id, t.name]))
  const runnerOf = new Map((runners ?? []).map((m) => [m.id, { label: `${listName(m.first_name, m.last_name)} (${m.date_of_birth.slice(0, 4)})`, sex: m.sex }]))
  const requesterOf = new Map((requesters ?? []).map((p) => [p.user_id, p]))
  const eventLabel = new Map(events.map((e) => [e.id, e.label]))
  const eventOf = new Map(events.map((e) => [e.id, e]))
  const requests = (pending ?? []).flatMap((r): { id: string; name: string; countryCode: string | null; detail: ReactNode; sex?: 'female' | 'male'; photo?: string; marks?: string; below?: string }[] => {
    const event = eventLabel.get(r.competition_event_id) ?? 'Event'
    if (r.team_name) {
      const legs = (r.team_members ?? []).map((m, i) => (
        <span key={m}>
          {i > 0 && ', '}
          {i < 4 ? '' : 'reserve '}
          <span className={nameColor(runnerOf.get(m)?.sex)}>{runnerOf.get(m)?.label ?? 'unknown'}</span>
        </span>
      ))
      const team = r.meet_team_id && meetTeamOf.has(r.meet_team_id) ? `. Team: ${meetTeamOf.get(r.meet_team_id)}` : ''
      return [{ id: r.id, name: r.team_name, countryCode: null, detail: <><GenderText>{event}</GenderText>. Runners, born: {legs}. Entered by their coach{team}</> }]
    }
    const p = r.managed_athletes ?? requesterOf.get(r.user_id)
    if (!p) return []
    const detail = `${event}. Born ${p.date_of_birth.slice(0, 4)}${p.club ? `, ${p.club}` : ''}${r.managed_athletes ? '. Entered by their coach' : ''}${r.meet_team_id && meetTeamOf.has(r.meet_team_id) ? `. Team: ${meetTeamOf.get(r.meet_team_id)}` : ''}`
    const ev = eventOf.get(r.competition_event_id)
    const mark = (value: number) => formatMark(value, ev!.def.result_type, { road: ev!.def.road_race_profile })
    const marks = ev
      ? [r.pb !== null && `${MARK_LABEL.pb} ${mark(r.pb)}`, r.sb !== null && `${MARK_LABEL.sb.toLowerCase()} ${mark(r.sb)}`, r.seed_mark && `${MARK_LABEL.seed.toLowerCase()} ${r.seed_mark}`]
          .filter(Boolean)
          .join(', ')
          .replace(/^./, (x) => x.toUpperCase())
      : ''
    const met = ev ? standardMet(ev.entry_standard, r.pb, r.sb, ev.def.result_type) : 'met'
    const below = met === 'met' ? undefined : `${met === 'none' ? 'No best given' : 'Below the entry standard'} (${standardText(ev!.entry_standard!, ev!.def)})`
    return [{ marks, below, id: r.id, name: listName(p.first_name, p.last_name), countryCode: p.country_code, sex: p.sex, detail: <GenderText>{detail}</GenderText>, photo: r.managed_athletes ? undefined : photos.get(r.user_id) }]
  })
  // Accept all leaves out the ones to look at: below the entry standard, or without a best to compare.
  const ready = requests.filter((r) => !r.below)
  const acceptedNow = Number(query.accepted)
  const notice =
    typeof query.notice === 'string'
      ? NOTICES[query.notice]
      : query.accepted !== undefined && Number.isInteger(acceptedNow)
        ? {
            tone: acceptedNow > 0 ? ('success' as const) : ('error' as const),
            text: `${acceptedNow === 0 ? 'No requests were accepted.' : `${acceptedNow} ${acceptedNow === 1 ? 'request' : 'requests'} accepted. The athletes are entered and added to yours.`}${acceptedNow < Number(query.asked) ? ' Any still listed below need a look: press Accept on one to see why it could not be accepted.' : ''}`,
          }
        : undefined

  const header = (
    <>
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
      <CompetitionTabs id={c.id} current="entries" staff={isStaff} manage={canManage} />
      {canManage && requests.length > 0 && (
        <section aria-labelledby="requests" className="mt-8 rounded-md border border-sprint/40 bg-ice/40 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="requests" className="text-[20px] font-bold italic text-night">
              Requests to enter
              <span className="ml-2 font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{requests.length}</span>
            </h2>
            {ready.length > 1 && (
              <ConfirmAction
                // New requests or fewer left: start from the plain button again.
                key={ready.map((r) => r.id).join()}
                action={acceptAllRegistrations}
                fields={{ competition_id: c.id, competition_event_id: selected?.id ?? '', registrations: ready.map((r) => r.id).join() }}
                label={ready.length === requests.length ? 'Accept all' : `Accept the ${ready.length} that meet the standard`}
                question={`Accept ${ready.length === requests.length ? 'all ' : ''}${ready.length} requests?`}
                confirmLabel={ready.length === requests.length ? 'Accept all' : `Accept ${ready.length}`}
                pendingLabel="Accepting…"
                summary={`${ready.length} requests to enter`}
                positive
              />
            )}
          </div>
          <p className="mt-1 text-[15px] text-muted-foreground">Athletes and coaches asked on the public site. Accepting enters the athlete or team and adds the athletes to yours.{' '}
            <Link href={`/competitions/${c.id}/requests`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Search and filter all requests
            </Link>
          </p>
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {requests.map((r) => {
              const name = r.name
              return (
                <li key={r.id}>
                  <form action={decideRegistration} className="grid gap-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] md:items-center">
                    <input type="hidden" name="registration" value={r.id} />
                    <input type="hidden" name="competition_id" value={c.id} />
                    <input type="hidden" name="competition_event_id" value={selected?.id ?? ''} />
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar src={r.photo} name={name} className="size-12" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-semibold text-night">
                          <Flag code={r.countryCode} />
                          <span className={nameColor(r.sex)}>{name}</span>
                        </span>
                        <span className="block text-[15px] text-muted-foreground">{r.detail}</span>
                        {r.marks && <span className="block text-[15px] tabular-nums text-night">{r.marks}</span>}
                        {r.below && <span className="mt-1 inline-block rounded bg-amber/30 px-2 py-0.5 text-sm font-semibold text-night">{r.below}</span>}
                      </span>
                    </span>
                    <Input name="note" maxLength={200} placeholder="Reason, if you decline" aria-label={`Reason for declining ${name} (optional)`} className="h-10" />
                    <span className="flex gap-2">
                      <Button type="submit" name="decision" value="accept" size="sm">
                        Accept
                      </Button>
                      <Button type="submit" name="decision" value="decline" size="sm" variant="outline">
                        Decline
                      </Button>
                    </span>
                  </form>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )

  if (!selected) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
        {header}
        <p className="mt-10 max-w-[60ch] text-muted-foreground">
          There are no events to enter yet.{' '}
          <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Add events first.
          </Link>
        </p>
      </main>
    )
  }

  const isRelay = selected.def.category === 'relay'
  const [{ data: entries }, { data: bibs }, { data: athletes }, { data: clubs }, { data: adders }, allClubs] = await Promise.all([
    supabase
      .from('entries')
      .select(
        'id, entry_mark, status, athlete_id, team_name, athletes(first_name, last_name, sex, country_code, clubs(name, short_name)), relay_members(leg, athlete_id, athletes(first_name, last_name, sex))',
      )
      .eq('competition_event_id', selected.id),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    supabase
      .from('athletes')
      .select('id, user_id, managed_athlete_id, first_name, last_name, sex, date_of_birth, country_code, clubs(name, short_name)')
      .eq('organization_id', org.id)
      .order('last_name')
      .order('first_name')
      .limit(3000),
    isRelay ? supabase.from('clubs').select('name').eq('organization_id', org.id).order('name') : Promise.resolve({ data: [] }),
    isRelay ? Promise.resolve({ data: null }) : supabase.rpc('athlete_adders', { p_competition: c.id }),
    canManage && !isRelay ? clubNames(supabase) : [],
  ])
  const addedBy = (adders ?? {}) as Record<string, string>

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const facePhotos = await athletePhotos(supabase, org.id)
  const rows = (entries ?? [])
    .flatMap((e) => (e.athletes && e.athlete_id ? [{ ...e, athlete: e.athletes, athleteId: e.athlete_id }] : []))
    .sort((a, b) => a.athlete.last_name.localeCompare(b.athlete.last_name) || a.athlete.first_name.localeCompare(b.athlete.first_name))
  const enteredIds = new Set(rows.map((r) => r.athleteId))
  const teams = (entries ?? [])
    .flatMap((e) => (e.team_name ? [{ ...e, name: e.team_name, members: [...e.relay_members].sort((a, b) => a.leg - b.leg) }] : []))
    .sort((a, b) => a.name.localeCompare(b.name))

  const ageOnDate = ageDate(c)
  const rule = {
    sex: selected.sex,
    isRelay,
    hasAgeGroup: Boolean(selected.age_group_id),
    minAge: selected.age_groups?.min_age ?? null,
    maxAge: selected.age_groups?.max_age ?? null,
  }
  // Relay runners are checked one by one, like single entries (the database does the same).
  const memberRule = { ...rule, isRelay: false }
  const fitsRelay = (athletes ?? []).filter((a) => isRelay && eligibility({ sex: a.sex, dateOfBirth: a.date_of_birth }, memberRule, ageOnDate).ok)
  const teamOf = new Map(teams.flatMap((t) => t.members.map((m) => [m.athlete_id, t.id] as const)))
  // A team's choices: everyone who fits and is not running for another team in this relay.
  const runnersFor = (teamId: string) =>
    fitsRelay
      .filter((a) => (teamOf.get(a.id) ?? teamId) === teamId)
      .map((a) => ({
        id: a.id,
        name: listName(a.first_name, a.last_name),
        sex: a.sex,
        club: [a.clubs?.short_name ?? a.clubs?.name, selected.sex === 'mixed' ? (a.sex === 'female' ? 'woman' : 'man') : null].filter(Boolean).join(', ') || null,
      }))
  const notEntered = (athletes ?? []).filter((a) => !enteredIds.has(a.id))
  const registered = [
    ...waiting.map((r) => ({
      key: r.managed_athlete_id ? `managed:${r.managed_athlete_id}` : `account:${r.user_id}`,
      askedEvent: r.competition_event_id === selected.id,
      details: r.managed_athletes ?? requesterOf.get(r.user_id) ?? null,
      photo: r.managed_athlete_id ? undefined : photos.get(r.user_id),
    })),
    ...(runners ?? []).map((m) => ({ key: `managed:${m.id}`, askedEvent: false, details: m })),
    // Accepted ones are on the organization's list already; only the club their coach typed is still of use.
    ...(accepted ?? []).flatMap((r) =>
      r.team_members
        ? r.team_members.map((m) => ({ key: `managed:${m}`, askedEvent: false, details: null }))
        : [{ key: r.managed_athlete_id ? `managed:${r.managed_athlete_id}` : `account:${r.user_id}`, askedEvent: false, details: r.managed_athletes }],
    ),
  ]
  const candidates = pickerAthletes({
    listed: (athletes ?? []).map((a) => ({ ...a, club: a.clubs?.short_name ?? a.clubs?.name ?? null, photo: facePhotos.get(a.id), addedBy: addedBy[a.id] })),
    registered,
    enteredHere: enteredIds,
    enteredInMeet: new Set(events.flatMap((e) => e.entries.flatMap((x) => x.athlete_id ?? []))),
    fits: (a) => eligibility(a, rule, ageOnDate).ok,
  })
  const missingBirthDate = notEntered.filter(
    (a) =>
      !a.date_of_birth &&
      rule.hasAgeGroup &&
      eligibility({ sex: a.sex, dateOfBirth: '2000-01-01' }, { ...rule, minAge: null, maxAge: null }, ageOnDate).ok,
  ).length

  const listedBy = [selected.sex !== 'mixed' && 'by sex', rule.hasAgeGroup && `by age on ${ageDayLabel(ageOnDate)}`].filter(Boolean).join(' and ')

  const eventLink = (eventId: string) => `/competitions/${c.id}/entries?event=${eventId}`

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {header}

      <div className="mt-8 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
        {/* Event picker: a list on wide screens, a menu on phones. */}
        <nav aria-label="Events" className="hidden lg:block">
          <ul className="sticky top-6 grid max-h-[calc(100vh-3rem)] gap-0.5 overflow-y-auto pr-1">
            {events.map((e) => {
              const active = e.id === selected.id
              return (
                <li key={e.id}>
                  <Link
                    href={eventLink(e.id)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-baseline justify-between gap-3 rounded-sm border-l-[3px] px-3 py-2 text-[15px] transition-colors',
                      active ? 'border-sprint bg-ice font-semibold text-night' : 'border-transparent text-muted-foreground hover:bg-ice/50 hover:text-night',
                    )}
                  >
                    <span className="min-w-0"><GenderText>{e.label}</GenderText></span>
                    <span className="font-display font-semibold tabular-nums">{e.entered}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <form className="flex items-end gap-3 lg:hidden" action={`/competitions/${c.id}/entries`}>
          <div className="grid min-w-0 flex-1 gap-1.5">
            <label htmlFor="event" className="text-[15px] font-semibold text-night">
              Event
            </label>
            <Select id="event" name="event" defaultValue={selected.id}>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label} ({e.entered})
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
            <GenderText>{selected.label}</GenderText>
            <span className="ml-2 font-display text-[18px] font-semibold not-italic tabular-nums text-muted-foreground">
              {selected.entered} entered
            </span>
          </h2>
          {canManage && (
            <section aria-labelledby="add-entries" className="mt-5 border-b border-border pb-8">
              <h3 id="add-entries" className="text-[20px] font-bold italic text-night">
                {isRelay ? 'Enter a team' : 'Enter athletes'}
              </h3>
              {isRelay ? (
                <div className="mt-3">
                  <AddRelayTeamForm competitionId={c.id} eventId={selected.id} clubs={(clubs ?? []).map((cl) => cl.name)} />
                </div>
              ) : (
                <>
                  <p className="mb-4 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                    Athletes who registered come first.{' '}
                    {org.verified_at ? 'Search a name to find anyone else on EdgeTime. ' : 'Once EdgeTime verifies your organization, you can search every athlete here. '}
                    If someone is not there, create them from the search.{' '}
                    Only those who fit this event are listed
                    {listedBy && `, ${listedBy}`}.{' '}
                    {missingBirthDate > 0 && `${missingBirthDate} more have no date of birth, which only EdgeTime support can add. `}
                    <Link href={`/organizations/${org.id}/athletes`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                      See your athletes
                    </Link>
                  </p>
                  <AddEntriesForm key={selected.id} competitionId={c.id} eventId={selected.id} candidates={candidates} searchAll={Boolean(org.verified_at)} create={{ sex: eventAthleteSex(selected.sex), country: c.country_code ?? '', countries: countryOptions(), clubs: allClubs }} />
                </>
              )}
            </section>
          )}

          {canManage && selected.entered > 0 && (
            <p className="mt-3 max-w-[62ch] text-[15px] text-muted-foreground">
              The box beside each {isRelay ? 'team' : 'athlete'} is the entry mark: their best {isRelay ? 'time' : 'time or distance'} before
              this meet. EdgeTime uses it to decide who goes in which heat and lane when it makes the start lists. Leave it empty if
              you do not know it.
            </p>
          )}

          {isRelay ? (
            teams.length === 0 ? (
              <p className="mt-4 text-muted-foreground">No teams are entered yet.</p>
            ) : (
              <ol className="divide-y divide-border border-b border-border">
                {teams.map((t) => {
                  const scratched = t.status === 'scratched'
                  const legs = RELAY_LEGS.map((_, i) => t.members.find((m) => m.leg === i + 1)?.athlete_id ?? null)
                  const runners = t.members.filter((m) => m.leg <= 4)
                  const reserves = t.members.filter((m) => m.leg > 4)
                  const named = (list: typeof t.members) =>
                    list.map((m, i) => (
                      <span key={m.athlete_id}>
                        {i > 0 && ', '}
                        <span className={nameColor(m.athletes?.sex)}>{m.athletes && listName(m.athletes.first_name, m.athletes.last_name)}</span>
                      </span>
                    ))
                  return (
                    <li key={t.id} className="grid gap-3 py-4">
                      {/* Side by side only on wide screens: beside the console sidebar and event list the name column has no room. */}
                      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center xl:grid-cols-[minmax(0,1fr)_auto_auto]">
                        <span className="min-w-0 sm:col-span-2 xl:col-span-1">
                          <span className={cn('block font-semibold', scratched ? 'text-muted-foreground line-through' : 'text-night')}>{t.name}</span>
                          <span className="block text-[15px] text-muted-foreground">
                            {runners.length === 0 ? 'No runners yet' : <>Running: {named(runners)}</>}
                            {runners.length > 0 && runners.length < 4 && ` (${4 - runners.length} to pick)`}
                            {reserves.length > 0 && <>. Reserves: {named(reserves)}</>}
                            {scratched && <span className="ml-2 font-semibold text-destructive">Scratched</span>}
                          </span>
                        </span>
                        {canManage ? (
                          <EntryMarkEditor id={t.id} competitionId={c.id} mark={t.entry_mark ?? ''} label={t.name} />
                        ) : (
                          <span className="font-display tabular-nums text-night">{t.entry_mark ?? '—'}</span>
                        )}
                        {canManage && (
                        <div className="flex items-center gap-1">
                          <form action={setEntryStatus}>
                            <input type="hidden" name="id" value={t.id} />
                            <input type="hidden" name="competition_id" value={c.id} />
                            <input type="hidden" name="competition_event_id" value={selected.id} />
                            <input type="hidden" name="status" value={scratched ? 'entered' : 'scratched'} />
                            <Button type="submit" size="sm" variant="ghost" aria-label={`${scratched ? 'Restore' : 'Scratch'} ${t.name}`}>
                              {scratched ? 'Restore' : 'Scratch'}
                            </Button>
                          </form>
                          <ConfirmAction
                            action={removeEntry}
                            fields={{ id: t.id, competition_id: c.id, competition_event_id: selected.id }}
                            label="Remove"
                            question="Remove team?"
                            confirmLabel="Yes, remove"
                            pendingLabel="Removing…"
                            summary={`${t.name} from ${selected.label}`}
                          />
                        </div>
                        )}
                      </div>
                      {canManage && (
                      <details open={runners.length < 4} className="rounded-md border border-border bg-line/40 px-4 py-3 [&[open]>summary]:mb-3">
                        <summary className="cursor-pointer text-[15px] font-semibold text-sprint-deep">Runners of {t.name}</summary>
                        <RelayTeamEditor id={t.id} competitionId={c.id} name={t.name} legs={legs} candidates={runnersFor(t.id)} />
                      </details>
                      )}
                    </li>
                  )
                })}
              </ol>
            )
          ) : rows.length === 0 ? (
            <p className="mt-4 text-muted-foreground">Nobody is entered yet.</p>
          ) : (
            <ol className="divide-y divide-border border-b border-border">
              {rows.map((r) => {
                const name = listName(r.athlete.first_name, r.athlete.last_name)
                const scratched = r.status === 'scratched'
                const bib = bibOf.get(r.athleteId)
                return (
                  <li key={r.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-3.5 xl:grid-cols-[3.5rem_minmax(0,1fr)_auto_auto] xl:items-center">
                    <span className="font-display text-[22px] font-bold tabular-nums leading-none text-night">
                      {bib ?? <span className="text-muted-foreground">—</span>}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-semibold">
                        <Avatar src={facePhotos.get(r.athleteId)} name={name} className="size-8 text-[13px]" />
                        <Flag code={r.athlete.country_code} />
                        <span className={cn('truncate', nameColor(r.athlete.sex), scratched && 'line-through')}>{name}</span>
                      </span>
                      <span className="block truncate text-[15px] text-muted-foreground">
                        {r.athlete.clubs?.name ?? 'No club'}
                        {scratched && <span className="ml-2 font-semibold text-destructive">Scratched</span>}
                      </span>
                      {addedBy[r.athleteId] && <AddedBy name={addedBy[r.athleteId]!} />}
                    </span>
                    <div className="col-start-2 xl:col-start-auto">
                      {canManage ? (
                        <EntryMarkEditor id={r.id} competitionId={c.id} mark={r.entry_mark ?? ''} label={name} />
                      ) : (
                        <span className="font-display tabular-nums text-night">{r.entry_mark ?? '—'}</span>
                      )}
                    </div>
                    {canManage && (
                    <div className="col-start-2 flex items-center gap-1 xl:col-start-auto">
                      <form action={setEntryStatus}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="competition_id" value={c.id} />
                        <input type="hidden" name="competition_event_id" value={selected.id} />
                        <input type="hidden" name="status" value={scratched ? 'entered' : 'scratched'} />
                        <Button type="submit" size="sm" variant="ghost" aria-label={`${scratched ? 'Restore' : 'Scratch'} ${name}`}>
                          {scratched ? 'Restore' : 'Scratch'}
                        </Button>
                      </form>
                      <ConfirmAction
                        action={removeEntry}
                        fields={{ id: r.id, competition_id: c.id, competition_event_id: selected.id }}
                        label="Remove"
                        question="Remove?"
                        confirmLabel="Yes, remove"
                        pendingLabel="Removing…"
                        summary={`${name} from ${selected.label}`}
                      />
                    </div>
                    )}
                  </li>
                )
              })}
            </ol>
          )}
          {isRelay && teams.length > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              The entry mark is the team’s best time for seeding. Runners must fit the event
              {rule.hasAgeGroup ? ' and its age group' : ''}
              {selected.sex === 'mixed' ? '; a mixed relay runs two women and two men' : ''}. Each athlete runs for one team.
            </p>
          )}
          {!isRelay && rows.length > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Entry marks are the athlete’s best for seeding: 10.45, 1:52.30 or 7.82. Scratch an athlete who will not start.
            </p>
          )}

          {!canManage && <p className="mt-10 max-w-[60ch] text-muted-foreground">Only the meet’s managers change the entries.</p>}
        </div>
      </div>
    </main>
  )
}
