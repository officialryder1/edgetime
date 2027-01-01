import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EventFacts } from '@/components/competitions/event-facts'
import { PageHeading } from '@/components/site/page-heading'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Select } from '@/components/ui/select'
import { AskRow } from '@/components/athlete/mark-boxes'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { photoUrls } from '@/lib/photos'
import { bannerUrl } from '@/lib/banners'
import { listName, eligibility, RELAY_LEGS, TEAM_NAME_MAX, nameColor } from '@/lib/athletes'
import { requireViewer } from '@/lib/auth/session'
import { formatCompetitionDay, formatCompetitionTime, registrationWindow, zoneName } from '@/lib/competitions'
import { ageDate, ageDayLabel, ageOn, bornIn, compareEvents, eventFor } from '@/lib/events'
import { refusalMessage } from '@/lib/registration'
import { marksAsked, standardText, usedStandard } from '@/lib/registration-marks'
import { cn } from '@/lib/utils'
import { changeTeam, requestEntries, requestTeam, withdrawRequest } from './actions'
import { UUID } from '@/lib/auth/validation'

export const metadata: Metadata = { title: 'Register — EdgeTime' }

const STATUS = {
  pending: { text: 'Waiting for the organizer', tone: 'bg-line text-night' },
  accepted: { text: 'Accepted', tone: 'bg-ice text-sprint-deep' },
  declined: { text: 'Declined', tone: 'bg-destructive/5 text-destructive' },
} as const

/**
 * An athlete asks to enter the events of a competition that fit them, and sees what the organizer decided.
 * A coach does the same for each of their athletes (?for=<athlete>), one athlete at a time, and asks to enter relay
 * teams of their athletes (Relay teams).
 */
export default async function RegisterPage({ params, searchParams }: PageProps<'/register/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const { supabase, user } = await requireViewer(`/register/${id}`)
  const forId = typeof query.for === 'string' && UUID.test(query.for) ? query.for : null
  const requestsOf = supabase
    .from('registrations')
    .select('id, competition_event_id, status, note, meet_team_id')
    .eq('competition_id', id)
    .eq('user_id', user.id)
    .is('team_name', null)

  const [{ data: c }, { data: me }, { data: eventRows }, { data: requests }, { data: mine }, { data: teamRequests }, { data: meetTeams }, photos, { data: fullEvents }] = await Promise.all([
    supabase
      .from('competitions')
      .select('id, name, status, starts_at, ends_at, entries_close_at, registration_open, ask_pb, ask_sb, ask_seed, limit_by, accept_automatically, timezone, venue_name, city, banner_path, age_counted, age_date, organizations(name)')
      .eq('id', id)
      .maybeSingle(),
    supabase.from('athlete_profiles').select('first_name, last_name, sex, date_of_birth, country_code').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('competition_events')
      .select('id, event_code, sex, hurdle_cm, implement_g, race_label, entries_open, entry_standard, age_group_id, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order, result_type, road_race_profile)')
      .eq('competition_id', id),
    forId ? requestsOf.eq('managed_athlete_id', forId) : requestsOf.is('managed_athlete_id', null),
    supabase.from('managed_athletes').select('id, first_name, last_name, sex, date_of_birth, country_code').eq('manager_id', user.id).order('last_name'),
    supabase
      .from('registrations')
      .select('id, competition_event_id, status, note, team_name, team_members, meet_team_id')
      .eq('competition_id', id)
      .eq('user_id', user.id)
      .not('team_name', 'is', null)
      .order('created_at'),
    supabase.from('competition_teams').select('id, name, sex').eq('competition_id', id).order('name'),
    photoUrls(supabase, [user.id]),
    supabase.rpc('full_events', { p_competition: id }),
  ])
  if (!c || c.status === 'draft' || !me) notFound()
  const athletes = mine ?? []
  const chosen = forId ? athletes.find((a) => a.id === forId) : me
  if (!chosen) notFound()
  const own = !forId

  const tz = c.timezone
  const ageOnDate = ageDate(c)
  const { closesAt, open, closedText } = registrationWindow(c)
  const requestOf = new Map((requests ?? []).map((r) => [r.competition_event_id, r]))

  const events = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, entry_standard: usedStandard(c.limit_by, e.entry_standard), def: e.event_definitions }] : []))
    .filter(
      (e) =>
        requestOf.has(e.id) ||
        eligibility(
          { sex: chosen.sex, dateOfBirth: chosen.date_of_birth },
          {
            sex: e.sex,
            isRelay: e.def.category === 'relay',
            hasAgeGroup: Boolean(e.age_group_id),
            minAge: e.age_groups?.min_age ?? null,
            maxAge: e.age_groups?.max_age ?? null,
          },
          ageOnDate,
        ).ok,
    )
    .sort(compareEvents)
  const full = new Set(fullEvents ?? [])
  const noPlace = (e: { id: string; entries_open: boolean }) => (e.entries_open ? (full.has(e.id) ? 'Full' : null) : 'Closed')
  const canAsk = open && events.some((e) => !requestOf.has(e.id) && !noPlace(e))
  // The meet's own teams (organizer's Teams tab) that fit this athlete; the pick rides on the request.
  const teams = (meetTeams ?? []).filter((t) => t.sex === 'mixed' || t.sex === (chosen.sex === 'female' ? 'women' : 'men'))
  const pickedId = (requests ?? []).find((r) => r.status !== 'declined' && r.meet_team_id)?.meet_team_id
  const picked = (meetTeams ?? []).find((t) => t.id === pickedId)

  // Relay teams come from the account's athletes: each relay lists who of them fits it.
  const athleteName = new Map(athletes.map((a) => [a.id, listName(a.first_name, a.last_name)]))
  const meetTeamName = new Map((meetTeams ?? []).map((t) => [t.id, t.name]))
  const relays = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions?.category === 'relay' ? [{ ...e, def: e.event_definitions }] : []))
    .sort(compareEvents)
    .map((e) => {
      const fits = athletes.filter(
        (a) =>
          eligibility(
            { sex: a.sex, dateOfBirth: a.date_of_birth },
            { sex: e.sex, isRelay: false, hasAgeGroup: Boolean(e.age_group_id), minAge: e.age_groups?.min_age ?? null, maxAge: e.age_groups?.max_age ?? null },
            ageOnDate,
          ).ok,
      )
      const women = fits.filter((a) => a.sex === 'female').length
      const enough = e.sex === 'mixed' ? women >= 2 && fits.length - women >= 2 : fits.length >= 4
      // Meet teams these runners can run for: the relay's own gender, or mixed.
      const meetTeamsFor = (meetTeams ?? []).filter((t) => t.sex === 'mixed' || t.sex === e.sex)
      return { ...e, fits, enough, meetTeamsFor, teams: (teamRequests ?? []).filter((t) => t.competition_event_id === e.id) }
    })

  const sent = Number(query.sent)
  const fromRelays = query.relay === '1' || typeof query.team === 'string'
  const notice =
    typeof query.error === 'string'
      ? { tone: 'error' as const, text: query.error === 'not_withdrawn' ? 'That request was already decided, so it cannot be withdrawn.' : refusalMessage(query.error) }
      : query.team === 'sent'
        ? { tone: 'success' as const, text: c.accept_automatically ? 'Team request sent. Below you see if it is accepted or waits for the organizer.' : 'Team request sent. The organizer will accept or decline it.' }
        : query.team === 'changed'
        ? { tone: 'success' as const, text: 'Team changed. It still waits for the organizer to accept or decline it.' }
        : query.withdrawn
        ? { tone: 'success' as const, text: 'Request withdrawn.' }
        : Number.isInteger(sent) && query.sent !== undefined
          ? { tone: 'success' as const, text: sent === 0 ? 'Those events were already asked for.' : `Request sent for ${sent} ${sent === 1 ? 'event' : 'events'}. ${c.accept_automatically ? 'Below you see which are accepted; the organizer decides on any that wait.' : 'The organizer will accept or decline it.'}` }
          : null

  const days = formatCompetitionDay(c.starts_at, tz)
  const lastDay = formatCompetitionDay(c.ends_at, tz)
  const place = [c.venue_name, c.city].filter(Boolean).join(', ')

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/results/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          Competition page
        </Link>
      </p>
      {notice && !fromRelays && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}
      {c.banner_path && (
        <div className="relative mb-6 aspect-[3/1] overflow-hidden rounded-xl bg-night">
          <Image src={bannerUrl(c.banner_path)} alt="" fill priority sizes="(min-width: 768px) 704px, 100vw" className="object-cover" />
        </div>
      )}
      <PageHeading title={c.name}>
        {days === lastDay ? days : `${days} to ${lastDay}`}
        {place && `, ${place}`}. Organized by {c.organizations?.name ?? 'an EdgeTime organization'}.
      </PageHeading>

      <p className={cn('mt-6 border-l-4 py-1 pl-4 text-[17px]', open ? 'border-sprint text-night' : 'border-destructive text-destructive')}>
        {closedText ?? `Registration closes ${formatCompetitionDay(closesAt, tz)} at ${formatCompetitionTime(closesAt, tz)} (${zoneName(tz)}).`}
      </p>

      <section aria-labelledby="you" className="mt-10">
        <h2 id="you" className="border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">
          Entering as
        </h2>
        {athletes.length > 0 && open && (
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] text-muted-foreground">
            <Link href={`/register/${c.id}/squad`} className={buttonVariants({})}>
              Enter your whole team
            </Link>
            or pick one person:
          </p>
        )}
        {athletes.length > 0 && (
          <ul aria-label="Who to enter" className="mt-4 flex flex-wrap gap-2">
            {[{ id: null, first_name: 'Myself', last_name: '', sex: me.sex, country_code: me.country_code }, ...athletes].map((a) => {
              const current = (a.id ?? null) === forId
              return (
                <li key={a.id ?? 'me'}>
                  <Link
                    href={a.id ? `/register/${c.id}?for=${a.id}` : `/register/${c.id}`}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'flex h-11 items-center gap-2 rounded-md border px-3 text-[16px] text-night',
                      current ? 'border-sprint-deep bg-ice font-semibold' : 'border-input bg-line hover:border-sprint-deep',
                    )}
                  >
                    <Avatar src={a.id ? undefined : photos.get(user.id)} name={a.id ? listName(a.first_name, a.last_name) : listName(me.first_name, me.last_name)} className="size-7 text-[12px]" />
                    <Flag code={a.country_code} />
                    <span className={nameColor(a.sex)}>
                      {listName(a.first_name, a.last_name)}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <div className="mt-4 flex items-center gap-3 text-[17px] text-night">
          <Avatar src={own ? photos.get(user.id) : undefined} name={listName(chosen.first_name, chosen.last_name)} />
          <p>
            <Flag code={chosen.country_code} className="mr-2" />
            <span className={cn('font-semibold', nameColor(chosen.sex))}>
              {listName(chosen.first_name, chosen.last_name)}
            </span>
            , <GenderText>{chosen.sex === 'female' ? 'women’s' : 'men’s'}</GenderText> events, {ageOn(chosen.date_of_birth, ageOnDate)} on {ageDayLabel(ageOnDate)}.
            {picked && (
              <>
                {' '}
                Team asked for: <span className="font-semibold">{picked.name}</span>.
              </>
            )}
          </p>
        </div>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
          {own
            ? 'Only events that fit you are listed.'
            : 'Only events that fit this athlete are listed.'}{' '}
          <Link href={`/my-athletes?next=/register/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            {athletes.length > 0 ? 'Add another athlete' : 'Entering athletes you coach? Add them first'}
          </Link>
          .
        </p>
      </section>

      <form action={requestEntries} className="mt-10">
        <input type="hidden" name="competition_id" value={c.id} />
        {forId && <input type="hidden" name="athlete" value={forId} />}
        <fieldset>
          <legend className="w-full border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">Events</legend>
          {events.length === 0 ? (
            <p className="mt-4 max-w-[60ch] text-[17px] text-muted-foreground">
              No events in this competition fit {own ? 'your' : 'this athlete’s'} age and category.
            </p>
          ) : (
            <ul className="divide-y divide-border border-b border-border">
              {events.map((e) => {
                const r = requestOf.get(e.id)
                const label = (
                  <span className="min-w-0">
                    <span className="block font-semibold text-night">{e.def.name}</span>
                    <span className="block text-[15px] text-muted-foreground">
                      <GenderText>{eventFor(e.sex, e.age_groups?.name ?? null)}</GenderText>
                      {e.age_groups && `, ${bornIn(e.age_groups.min_age, e.age_groups.max_age, ageOnDate).toLowerCase()}`}
                    </span>
                    <EventFacts code={e.event_code} sex={e.sex} ages={e.age_groups} size={e.hurdle_cm ?? e.implement_g} label={e.race_label} />
                    {e.entry_standard !== null && <span className="block text-[15px] text-night">Entry standard: {standardText(e.entry_standard, e.def)}</span>}
                  </span>
                )
                return (
                  <li key={e.id} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    {r ? (
                      <>
                        {label}
                        <span className="flex flex-wrap items-center gap-3">
                          <span className={cn('rounded px-2.5 py-1 text-sm font-semibold', STATUS[r.status].tone)}>{STATUS[r.status].text}</span>
                          {r.status === 'pending' && (
                            <Button type="submit" formAction={withdrawRequest.bind(null, r.id)} size="sm" variant="ghost" aria-label={`Withdraw ${e.def.name}`}>
                              Withdraw
                            </Button>
                          )}
                        </span>
                        {r.note && <span className="w-full text-[15px] text-muted-foreground">Organizer’s note: {r.note}</span>}
                      </>
                    ) : (
                      <>
                        <AskRow id={e.id} disabled={!open || Boolean(noPlace(e))} boxes={marksAsked(c, e.entry_standard)} event={e.def} what={e.def.name}>
                          {label}
                        </AskRow>
                        {open && noPlace(e) && <span className="rounded bg-line px-2.5 py-1 text-sm font-semibold text-night">{noPlace(e)}</span>}
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </fieldset>
        {canAsk && (
          <div className="mt-6 grid gap-3">
            {teams.length > 0 && (
              <label className="mb-3 grid max-w-sm gap-1.5">
                <span className="text-[15px] font-semibold text-night">Team (optional)</span>
                <Select name="team" defaultValue={picked?.id ?? ''}>
                  {!picked && <option value="">No team</option>}
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
                <span className="text-[15px] text-muted-foreground">
                  This meet has teams, such as state teams. Pick the one {own ? 'you compete' : 'this athlete competes'} for. The organizer can change it.
                </span>
              </label>
            )}
            <Button type="submit" size="lg" className="w-full sm:w-auto sm:justify-self-start">
              Ask to enter
            </Button>
            <p className="text-[15px] text-muted-foreground">Entry is free.{' '}
              {c.accept_automatically
                ? 'You are entered at once if you fit the event and meet its entry standard. If not, the organizer decides.'
                : 'The organizer accepts or declines each event.'}
              {events.some((e) => e.entry_standard !== null) && ' You can still ask if you are below an entry standard.'}
            </p>
          </div>
        )}
      </form>

      {relays.length > 0 && (
        <section id="relays" aria-labelledby="relays-title" className="mt-12 scroll-mt-8">
          <h2 id="relays-title" className="border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">
            Relay teams
          </h2>
          {fromRelays && notice && (
            <div className="mt-4">
              <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
            </div>
          )}
          <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
            {athletes.length === 0 ? (
              <>
                Teams are made of the athletes you coach.{' '}
                <Link href={`/my-athletes?next=/register/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Add your athletes first
                </Link>
                .
              </>
            ) : (
              `Pick four athletes in the order they go, and up to two reserves, from your athletes who fit the relay. ${c.accept_automatically ? 'A team is entered at once if it fits.' : 'The organizer accepts or declines each team.'}`
            )}
          </p>
          <ul className="mt-2 divide-y divide-border border-b border-border">
            {relays.map((e) => (
              <li key={e.id} className="py-4">
                <span className="block font-semibold text-night">{e.def.name}</span>
                <span className="block text-[15px] text-muted-foreground">
                  <GenderText>{eventFor(e.sex, e.age_groups?.name ?? null)}</GenderText>
                  {e.age_groups && `, ${bornIn(e.age_groups.min_age, e.age_groups.max_age, ageOnDate).toLowerCase()}`}
                </span>
                {e.teams.length > 0 && (
                  <ul className="mt-3 grid gap-2">
                    {e.teams.map((t) => (
                      <li key={t.id} className="rounded-md border border-border bg-line px-3 py-2">
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-night">{t.team_name}</span>
                          <span className="flex items-center gap-3">
                            <span className={cn('rounded px-2.5 py-1 text-sm font-semibold', STATUS[t.status].tone)}>{STATUS[t.status].text}</span>
                            {t.status === 'pending' && (
                              <form action={withdrawRequest.bind(null, t.id)}>
                                <input type="hidden" name="competition_id" value={c.id} />
                                <Button type="submit" size="sm" variant="ghost" aria-label={`Withdraw ${t.team_name}`}>
                                  Withdraw
                                </Button>
                              </form>
                            )}
                          </span>
                        </span>
                        <span className="block text-[15px] text-muted-foreground">
                          {(t.team_members ?? []).map((m, i) => `${i < 4 ? '' : 'Reserve: '}${athleteName.get(m) ?? 'Removed athlete'}`).join(', ')}
                        </span>
                        {t.meet_team_id && meetTeamName.get(t.meet_team_id) && (
                          <span className="block text-[15px] text-muted-foreground">Runs for {meetTeamName.get(t.meet_team_id)}</span>
                        )}
                        {t.note && <span className="block text-[15px] text-muted-foreground">Organizer’s note: {t.note}</span>}
                        {t.status === 'pending' && open && (
                          <details className="mt-2">
                            <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                              Change team
                            </summary>
                            <TeamForm
                              action={changeTeam.bind(null, t.id)}
                              competitionId={c.id}
                              eventId={e.id}
                              relay={e}
                              team={{ name: t.team_name ?? '', members: t.team_members ?? [], meetTeamId: t.meet_team_id }}
                              submit="Save changes"
                            />
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {athletes.length > 0 &&
                  open &&
                  (noPlace(e) ? (
                    <p className="mt-2 text-[15px] text-muted-foreground">{noPlace(e) === 'Full' ? 'This relay is full.' : 'This relay takes no more teams.'}</p>
                  ) : e.enough ? (
                    <details className="group mt-3" open={e.teams.length === 0 && relays.length === 1}>
                      <summary className="cursor-pointer text-[16px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                        Enter {e.teams.length > 0 ? 'another' : 'a'} team
                      </summary>
                      <TeamForm action={requestTeam} competitionId={c.id} eventId={e.id} relay={e} submit="Ask to enter this team" />
                    </details>
                  ) : (
                    <p className="mt-2 text-[15px] text-muted-foreground">
                      {e.sex === 'mixed'
                        ? 'A mixed team needs two women and two men from your athletes who fit this relay.'
                        : `A team needs four of your athletes who fit this relay; ${e.fits.length === 0 ? 'none do' : `only ${e.fits.length} ${e.fits.length === 1 ? 'does' : 'do'}`}.`}
                    </p>
                  ))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

type Runner = { id: string; first_name: string; last_name: string; sex: 'female' | 'male' }

/**
 * Team name, four legs in running order and up to two reserves, from the coach's athletes who fit the relay.
 * Empty for a new team; filled in with the team as it is when changing one that waits for the organizer (a runner who
 * no longer fits the relay shows as empty, to be picked again).
 */
function TeamForm({
  action,
  competitionId,
  eventId,
  relay,
  team,
  submit,
}: {
  action: (form: FormData) => Promise<void>
  competitionId: string
  eventId: string
  relay: { sex: string; fits: Runner[]; meetTeamsFor: { id: string; name: string }[] }
  team?: { name: string; members: string[]; meetTeamId?: string | null }
  submit: string
}) {
  const key = team ? `${eventId}-${team.name}` : eventId
  return (
    <form action={action} className="mt-4 grid gap-4 rounded-md border border-border bg-white p-4">
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="event" value={eventId} />
      <Field name="team_name" id={`team-${key}`} label="Team name" maxLength={TEAM_NAME_MAX} required placeholder="Kings College A" defaultValue={team?.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        {RELAY_LEGS.map((leg, i) => (
          <label key={i} className="grid gap-1.5">
            <span className="text-[15px] font-semibold text-night">{leg}</span>
            <Select name={`leg${i + 1}`} required={i < 4} defaultValue={team?.members[i] ?? ''}>
              <option value="">{i < 4 ? 'Choose an athlete' : 'Nobody'}</option>
              {relay.fits.map((a) => (
                <option key={a.id} value={a.id} className={nameColor(a.sex)}>
                  {listName(a.first_name, a.last_name)}
                  {relay.sex === 'mixed' ? (a.sex === 'female' ? ' (woman)' : ' (man)') : ''}
                </option>
              ))}
            </Select>
          </label>
        ))}
      </div>
      {relay.meetTeamsFor.length > 0 && (
        <label className="grid max-w-sm gap-1.5">
          <span className="text-[15px] font-semibold text-night">Runs for (optional)</span>
          <Select name="meet_team" defaultValue={team?.meetTeamId ?? ''}>
            <option value="">No meet team</option>
            {relay.meetTeamsFor.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <span className="text-[15px] text-muted-foreground">One of this meet’s teams, such as a state. Every athlete in the relay joins it once the organizer accepts.</span>
        </label>
      )}
      <Button type="submit" className="sm:justify-self-start">
        {submit}
      </Button>
    </form>
  )
}
