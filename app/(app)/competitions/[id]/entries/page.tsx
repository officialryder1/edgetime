import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { decideRegistration, removeEntry, setEntryStatus } from '@/app/(app)/competitions/entry-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { AddEntriesForm, EntryMarkEditor } from '@/components/competitions/entry-forms'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { eligibility, listName } from '@/lib/athletes'
import { loadCompetition } from '@/lib/competition-access'
import { utcToLocal } from '@/lib/competitions'
import { categoryOrder, eventFor } from '@/lib/events'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Entries — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  scratched: { tone: 'success', text: 'Marked as scratched. The entry stays on record and can be restored.' },
  restored: { tone: 'success', text: 'Entry restored.' },
  'entry-removed': { tone: 'success', text: 'Entry removed.' },
  'request-accepted': { tone: 'success', text: 'Request accepted. The athlete is entered and added to your athletes.' },
  'request-declined': { tone: 'success', text: 'Request declined. The athlete sees your note.' },
  'already-decided': { tone: 'error', text: 'Someone already decided that request.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

const SEX_ORDER = { women: 0, men: 1, mixed: 2 } as const

export default async function EntriesPage({ params, searchParams }: PageProps<'/competitions/[id]/entries'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage } = await loadCompetition(id, `/competitions/${id}/entries`)
  if (!canManage) notFound()

  const { data: eventRows } = await supabase
    .from('competition_events')
    .select('id, sex, age_group_id, age_groups(name, min_age, max_age, sort_order), event_definitions(name, category, sort_order), entries(status)')
    .eq('competition_id', c.id)
  const events = (eventRows ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
    .sort(
      (a, b) =>
        categoryOrder(a.def.category) - categoryOrder(b.def.category) ||
        a.def.sort_order - b.def.sort_order ||
        (a.age_groups?.sort_order ?? -1) - (b.age_groups?.sort_order ?? -1) ||
        SEX_ORDER[a.sex] - SEX_ORDER[b.sex],
    )
    .map((e) => ({
      ...e,
      label: `${e.def.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
      entered: e.entries.filter((x) => x.status === 'entered').length,
    }))

  const selected = events.find((e) => e.id === query.event) ?? events[0]

  // Requests to enter, waiting for a decision (registration on the public site): an athlete for themselves,
  // or a coach for one of their athletes (managed_athletes).
  const { data: pending } = await supabase
    .from('registrations')
    .select('id, user_id, competition_event_id, created_at, managed_athletes(first_name, last_name, date_of_birth, club, country_code)')
    .eq('competition_id', c.id)
    .eq('status', 'pending')
    .order('created_at')
  const selfIds = [...new Set((pending ?? []).filter((p) => !p.managed_athletes).map((p) => p.user_id))]
  const { data: requesters } = selfIds.length
    ? await supabase.from('athlete_profiles').select('user_id, first_name, last_name, date_of_birth, club, country_code').in('user_id', selfIds)
    : { data: [] }
  const requesterOf = new Map((requesters ?? []).map((p) => [p.user_id, p]))
  const eventLabel = new Map(events.map((e) => [e.id, e.label]))
  const requests = (pending ?? []).flatMap((r) => {
    const p = r.managed_athletes ?? requesterOf.get(r.user_id)
    return p ? [{ ...r, person: p, byCoach: Boolean(r.managed_athletes), event: eventLabel.get(r.competition_event_id) ?? 'Event' }] : []
  })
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
      <CompetitionTabs id={c.id} current="entries" manage={canManage} />
      {requests.length > 0 && (
        <section aria-labelledby="requests" className="mt-8 rounded-md border border-sprint/40 bg-ice/40 p-4 sm:p-6">
          <h2 id="requests" className="text-[20px] font-bold italic text-night">
            Requests to enter
            <span className="ml-2 font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{requests.length}</span>
          </h2>
          <p className="mt-1 text-[15px] text-muted-foreground">Athletes and coaches asked on the public site. Accepting enters the athlete and adds them to your athletes.</p>
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {requests.map((r) => {
              const name = listName(r.person.first_name, r.person.last_name)
              return (
                <li key={r.id}>
                  <form action={decideRegistration} className="grid gap-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] md:items-center">
                    <input type="hidden" name="registration" value={r.id} />
                    <input type="hidden" name="competition_id" value={c.id} />
                    <input type="hidden" name="competition_event_id" value={selected?.id ?? ''} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-semibold text-night">
                        <Flag code={r.person.country_code} />
                        {name}
                      </span>
                      <span className="block text-[15px] text-muted-foreground">
                        {r.event}. Born {r.person.date_of_birth.slice(0, 4)}
                        {r.person.club && `, ${r.person.club}`}
                        {r.byCoach && '. Entered by their coach'}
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
  const [{ data: entries }, { data: bibs }, { data: athletes }] = await Promise.all([
    supabase
      .from('entries')
      .select('id, entry_mark, status, athlete_id, athletes(first_name, last_name, country_code, clubs(name, short_name))')
      .eq('competition_event_id', selected.id),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    isRelay
      ? Promise.resolve({ data: [] })
      : supabase
          .from('athletes')
          .select('id, first_name, last_name, sex, date_of_birth, clubs(name, short_name)')
          .eq('organization_id', org.id)
          .order('last_name')
          .order('first_name')
          .limit(3000),
  ])

  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const rows = (entries ?? [])
    .flatMap((e) => (e.athletes ? [{ ...e, athlete: e.athletes }] : []))
    .sort((a, b) => a.athlete.last_name.localeCompare(b.athlete.last_name) || a.athlete.first_name.localeCompare(b.athlete.first_name))
  const enteredIds = new Set(rows.map((r) => r.athlete_id))

  const year = Number(utcToLocal(c.starts_at, c.timezone).date.slice(0, 4))
  const rule = {
    sex: selected.sex,
    isRelay,
    hasAgeGroup: Boolean(selected.age_group_id),
    minAge: selected.age_groups?.min_age ?? null,
    maxAge: selected.age_groups?.max_age ?? null,
  }
  const notEntered = (athletes ?? []).filter((a) => !enteredIds.has(a.id))
  const candidates = notEntered
    .filter((a) => eligibility({ sex: a.sex, dateOfBirth: a.date_of_birth }, rule, year).ok)
    .map((a) => ({ id: a.id, name: listName(a.first_name, a.last_name), club: a.clubs?.short_name ?? a.clubs?.name ?? null }))
  const missingBirthDate = notEntered.filter(
    (a) =>
      !a.date_of_birth &&
      rule.hasAgeGroup &&
      eligibility({ sex: a.sex, dateOfBirth: '2000-01-01' }, { ...rule, minAge: null, maxAge: null }, year).ok,
  ).length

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
                    <span className="min-w-0">{e.label}</span>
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
            {selected.label}
            <span className="ml-2 font-display text-[18px] font-semibold not-italic tabular-nums text-muted-foreground">
              {selected.entered} entered
            </span>
          </h2>

          {rows.length === 0 ? (
            <p className="mt-4 text-muted-foreground">Nobody is entered yet.</p>
          ) : (
            <ol className="divide-y divide-border border-b border-border">
              {rows.map((r) => {
                const name = listName(r.athlete.first_name, r.athlete.last_name)
                const scratched = r.status === 'scratched'
                const bib = bibOf.get(r.athlete_id)
                return (
                  <li key={r.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-3.5 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto_auto] sm:items-center">
                    <span className="font-display text-[22px] font-bold tabular-nums leading-none text-night">
                      {bib ?? <span className="text-muted-foreground">—</span>}
                    </span>
                    <span className="min-w-0">
                      <span className={cn('flex items-center gap-2 font-semibold', scratched ? 'text-muted-foreground line-through' : 'text-night')}>
                        <Flag code={r.athlete.country_code} />
                        <span className="truncate">{name}</span>
                      </span>
                      <span className="block truncate text-[15px] text-muted-foreground">
                        {r.athlete.clubs?.name ?? 'No club'}
                        {scratched && <span className="ml-2 font-semibold text-destructive">Scratched</span>}
                      </span>
                    </span>
                    <div className="col-start-2 sm:col-start-auto">
                      <EntryMarkEditor id={r.id} competitionId={c.id} mark={r.entry_mark ?? ''} label={name} />
                    </div>
                    <div className="col-start-2 flex items-center gap-1 sm:col-start-auto">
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
                  </li>
                )
              })}
            </ol>
          )}
          {rows.length > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Entry marks are the athlete’s best for seeding: 10.45, 1:52.30 or 7.82. Scratch an athlete who will not start.
            </p>
          )}

          <section aria-labelledby="add-entries" className="mt-12">
            <h3 id="add-entries" className="text-[20px] font-bold italic text-night">
              Enter athletes
            </h3>
            {isRelay ? (
              <p className="mt-3 max-w-[60ch] text-muted-foreground">
                Relays take teams rather than single athletes. Relay teams come in a later update.
              </p>
            ) : candidates.length === 0 ? (
              <p className="mt-3 max-w-[60ch] text-muted-foreground">
                {(athletes ?? []).length === 0 ? 'The athlete list is empty. ' : 'Everyone who can enter this event is entered. '}
                <Link href={`/organizations/${org.id}/athletes`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Add athletes to {org.name}
                </Link>
              </p>
            ) : (
              <>
                <p className="mb-4 mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
                  Only athletes who fit this event are listed
                  {rule.hasAgeGroup ? ', by sex and by age on 31 December' : ', by sex'}.{' '}
                  {missingBirthDate > 0 && `${missingBirthDate} more need a date of birth first. `}
                  <Link href={`/organizations/${org.id}/athletes`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                    Manage athletes
                  </Link>
                </p>
                <AddEntriesForm competitionId={c.id} eventId={selected.id} candidates={candidates} />
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
