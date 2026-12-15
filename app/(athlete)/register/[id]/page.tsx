import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { eligibility } from '@/lib/athletes'
import { requireViewer } from '@/lib/auth/session'
import { formatCompetitionDay, formatCompetitionTime, utcToLocal, zoneName } from '@/lib/competitions'
import { bornIn, categoryOrder, eventFor } from '@/lib/events'
import { refusalMessage } from '@/lib/registration'
import { cn } from '@/lib/utils'
import { requestEntries, withdrawRequest } from './actions'

export const metadata: Metadata = { title: 'Register — EdgeTime' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SEX_ORDER = { women: 0, men: 1, mixed: 2 } as const
const STATUS = {
  pending: { text: 'Waiting for the organizer', tone: 'bg-line text-night' },
  accepted: { text: 'Accepted', tone: 'bg-ice text-sprint-deep' },
  declined: { text: 'Declined', tone: 'bg-destructive/5 text-destructive' },
} as const

/**
 * An athlete asks to enter the events of a competition that fit them, and sees what the organizer decided.
 * A coach does the same for each of their athletes (?for=<athlete>), one athlete at a time.
 */
export default async function RegisterPage({ params, searchParams }: PageProps<'/register/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const { supabase, user } = await requireViewer(`/register/${id}`)
  const forId = typeof query.for === 'string' && UUID.test(query.for) ? query.for : null
  const requestsOf = supabase
    .from('registrations')
    .select('id, competition_event_id, status, note')
    .eq('competition_id', id)
    .eq('user_id', user.id)

  const [{ data: c }, { data: me }, { data: eventRows }, { data: requests }, { data: mine }] = await Promise.all([
    supabase
      .from('competitions')
      .select('id, name, status, starts_at, ends_at, entries_close_at, timezone, venue_name, city, organizations(name)')
      .eq('id', id)
      .maybeSingle(),
    supabase.from('athlete_profiles').select('first_name, last_name, sex, date_of_birth, country_code').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('competition_events')
      .select('id, sex, age_group_id, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order)')
      .eq('competition_id', id),
    forId ? requestsOf.eq('managed_athlete_id', forId) : requestsOf.is('managed_athlete_id', null),
    supabase.from('managed_athletes').select('id, first_name, last_name, sex, date_of_birth, country_code').eq('manager_id', user.id).order('last_name'),
  ])
  if (!c || c.status === 'draft' || !me) notFound()
  const athletes = mine ?? []
  const chosen = forId ? athletes.find((a) => a.id === forId) : me
  if (!chosen) notFound()
  const own = !forId

  const tz = c.timezone
  const year = Number(utcToLocal(c.starts_at, tz).date.slice(0, 4))
  const closesAt = c.entries_close_at ?? c.starts_at
  const open = c.status === 'published' && new Date() < new Date(closesAt)
  const requestOf = new Map((requests ?? []).map((r) => [r.competition_event_id, r]))

  const events = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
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
          year,
        ).ok,
    )
    .sort(
      (a, b) =>
        categoryOrder(a.def.category) - categoryOrder(b.def.category) ||
        a.def.sort_order - b.def.sort_order ||
        (a.age_groups?.sort_order ?? -1) - (b.age_groups?.sort_order ?? -1) ||
        SEX_ORDER[a.sex] - SEX_ORDER[b.sex],
    )
  const canAsk = open && events.some((e) => !requestOf.has(e.id))

  const sent = Number(query.sent)
  const notice =
    typeof query.error === 'string'
      ? { tone: 'error' as const, text: query.error === 'not_withdrawn' ? 'That request was already decided, so it cannot be withdrawn.' : refusalMessage(query.error) }
      : query.withdrawn
        ? { tone: 'success' as const, text: 'Request withdrawn.' }
        : Number.isInteger(sent) && query.sent !== undefined
          ? { tone: 'success' as const, text: sent === 0 ? 'Those events were already asked for.' : `Request sent for ${sent} ${sent === 1 ? 'event' : 'events'}. The organizer will accept or decline it.` }
          : null

  const days = formatCompetitionDay(c.starts_at, tz)
  const lastDay = formatCompetitionDay(c.ends_at, tz)
  const place = [c.venue_name, c.city].filter(Boolean).join(', ')

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="mb-4 text-[15px]">
        <Link href={`/results/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          Competition page
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}
      <PageHeading title={c.name}>
        {days === lastDay ? days : `${days} to ${lastDay}`}
        {place && `, ${place}`}. Organized by {c.organizations?.name ?? 'an EdgeTime organization'}.
      </PageHeading>

      <p className={cn('mt-6 border-l-4 py-1 pl-4 text-[17px]', open ? 'border-sprint text-night' : 'border-destructive text-destructive')}>
        {c.status === 'cancelled'
          ? 'This competition was cancelled.'
          : open
            ? `Registration closes ${formatCompetitionDay(closesAt, tz)} at ${formatCompetitionTime(closesAt, tz)} (${zoneName(tz)}).`
            : 'Registration has closed.'}
      </p>

      <section aria-labelledby="you" className="mt-10">
        <h2 id="you" className="border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">
          Entering as
        </h2>
        {athletes.length > 0 && (
          <ul aria-label="Who to enter" className="mt-4 flex flex-wrap gap-2">
            {[{ id: null, first_name: 'Myself', last_name: '', country_code: me.country_code }, ...athletes].map((a) => {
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
                    <Flag code={a.country_code} />
                    {a.first_name} {a.last_name}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-4 text-[17px] text-night">
          <Flag code={chosen.country_code} className="mr-2" />
          <span className="font-semibold">
            {chosen.first_name} {chosen.last_name}
          </span>
          , {chosen.sex === 'female' ? 'women’s' : 'men’s'} events, {year - Number(chosen.date_of_birth.slice(0, 4))} on 31 December {year}.
        </p>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
          {own
            ? 'Only events that fit you are listed. Your name, date of birth and events category are locked once you ask to enter.'
            : 'Only events that fit this athlete are listed. Their name, date of birth and events category are locked once you ask to enter.'}{' '}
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
                      {eventFor(e.sex, e.age_groups?.name ?? null)}
                      {e.age_groups && `, ${bornIn(e.age_groups.min_age, e.age_groups.max_age, year).toLowerCase()}`}
                    </span>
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
                      <label className={cn('flex flex-1 items-center gap-4', open ? 'cursor-pointer' : 'opacity-60')}>
                        <input type="checkbox" name="event" value={e.id} disabled={!open} className="size-5 shrink-0 accent-sprint-deep" />
                        {label}
                      </label>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </fieldset>
        {canAsk && (
          <div className="mt-6 grid gap-3">
            <Button type="submit" size="lg" className="w-full sm:w-auto sm:justify-self-start">
              Ask to enter
            </Button>
            <p className="text-[15px] text-muted-foreground">Entry is free. The organizer accepts or declines each event.</p>
          </div>
        )}
      </form>
    </main>
  )
}
