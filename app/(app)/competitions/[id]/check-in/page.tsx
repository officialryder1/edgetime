import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { scratchNoShows, setCheckInMode } from '@/app/(app)/competitions/check-in-actions'
import { CheckInButton } from '@/components/competitions/check-in-button'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { GenderText } from '@/components/ui/gender-text'
import { loadCompetition } from '@/lib/competition-access'
import { entrant } from '@/lib/entrants'
import { compareEvents, eventFor } from '@/lib/events'
import { photoUrls } from '@/lib/photos'
import { nameColor } from '@/lib/athletes'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Check-in — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  on: { tone: 'success', text: 'Check-in is on. First rounds are now seeded from checked-in athletes only.' },
  off: { tone: 'success', text: 'Check-in is off. Everyone entered is seeded.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

/** The call room: pick an event, find athletes by name or bib, tap them in. */
export default async function CheckInPage({ params, searchParams }: PageProps<'/competitions/[id]/check-in'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, canEnterResults, isStaff } = await loadCompetition(id, `/competitions/${id}/check-in`)
  if (!isStaff) notFound()

  const [{ data: setting }, { data: events }, { data: bibs }] = await Promise.all([
    supabase.from('competitions').select('check_in').eq('id', c.id).maybeSingle(),
    supabase
      .from('competition_events')
      .select('id, sex, age_groups(name, sort_order), event_definitions(name, category, sort_order), entries(id)')
      .eq('competition_id', c.id),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
  ])
  const on = setting?.check_in ?? false
  const withEntries = (events ?? [])
    .filter((e) => e.event_definitions && e.entries.length > 0)
    .sort(compareEvents)
  const label = (e: (typeof withEntries)[number]) => `${e.event_definitions!.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`
  const selected = withEntries.find((e) => e.id === query.event) ?? withEntries[0]
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 60) : ''

  const { data: entries } = selected
    ? await supabase
        .from('entries')
        .select('id, status, athlete_id, team_name, checked_in_at, athletes(first_name, last_name, sex, country_code, user_id, clubs(name)), relay_members(leg, athletes(first_name, last_name))')
        .eq('competition_event_id', selected.id)
    : { data: [] }
  // Faces for the call room, where the athlete added one (managers only: the bucket's rules).
  const photos = await photoUrls(supabase, (entries ?? []).flatMap((e) => e.athletes?.user_id ?? []))
  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const people = (entries ?? [])
    .flatMap((e) => {
      const who = entrant(e)
      return who ? [{ id: e.id, who, photo: photos.get(e.athletes?.user_id ?? ''), bib: who.athleteId ? (bibOf.get(who.athleteId) ?? null) : null, scratched: e.status === 'scratched', in: e.checked_in_at !== null }] : []
    })
    .sort((a, b) => (a.bib ?? 99999) - (b.bib ?? 99999) || a.who.name.localeCompare(b.who.name))
  const active = people.filter((p) => !p.scratched)
  const checked = active.filter((p) => p.in).length
  const needle = q.toLowerCase()
  const shown = needle ? people.filter((p) => p.who.name.toLowerCase().includes(needle) || String(p.bib ?? '') === needle || (p.who.detail ?? '').toLowerCase().includes(needle)) : people
  const missing = active.length - checked
  const scratchedNow = Number(query.n)
  const notice =
    query.notice === 'no-shows' && Number.isInteger(scratchedNow)
      ? {
          tone: 'success' as const,
          text:
            scratchedNow === 0
              ? 'Nobody to scratch: everyone left in this event is checked in.'
              : `Scratched ${scratchedNow} ${scratchedNow === 1 ? 'entry' : 'entries'} not checked in. Restore anyone on the Entries page.`,
        }
      : typeof query.notice === 'string'
        ? NOTICES[query.notice]
        : undefined
  const canCheck = canManage || canEnterResults

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="check-in" staff={isStaff} manage={canManage} />

      <section aria-labelledby="mode" className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-line px-5 py-4">
        <div className="max-w-[55ch]">
          <h2 id="mode" className="font-semibold text-night">
            Check-in is {on ? 'on' : 'off'}
          </h2>
          <p className="text-[15px] text-muted-foreground">
            {on
              ? 'First rounds are seeded from checked-in athletes only. Anyone not checked in is left off the start list.'
              : 'Everyone entered is seeded. Turn check-in on to seed only athletes who report to the call room.'}
          </p>
        </div>
        {canManage && (
          <form action={setCheckInMode}>
            <input type="hidden" name="competition_id" value={c.id} />
            <input type="hidden" name="on" value={String(!on)} />
            <Button type="submit" variant={on ? 'outline' : 'default'}>
              {on ? 'Turn check-in off' : 'Turn check-in on'}
            </Button>
          </form>
        )}
      </section>

      {!selected ? (
        <p className="mt-8 text-muted-foreground">Nobody is entered yet.</p>
      ) : (
        <>
          <form className="mt-8 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <div className="grid gap-1.5">
              <label htmlFor="event" className="text-[15px] font-semibold text-night">
                Event
              </label>
              <Select id="event" name="event" defaultValue={selected.id}>
                {withEntries.map((e) => (
                  <option key={e.id} value={e.id}>
                    {label(e)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="q" className="text-[15px] font-semibold text-night">
                Find by name, bib or club
              </label>
              <Input id="q" name="q" type="search" defaultValue={q} maxLength={60} />
            </div>
            <Button type="submit" variant="outline">
              Show
            </Button>
          </form>

          <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-sprint pb-2">
            <h2 className="text-[22px] font-bold italic text-night"><GenderText>{label(selected)}</GenderText></h2>
            <p className="font-display text-[20px] font-semibold tabular-nums text-night" aria-live="polite">
              {checked} <span className="text-[16px] text-muted-foreground">of {active.length} checked in</span>
            </p>
          </div>

          {on && canManage && missing > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-3">
              <p className="max-w-[55ch] text-[15px] text-muted-foreground">
                {missing} {missing === 1 ? 'is' : 'are'} not checked in. When the call room closes, scratch {missing === 1 ? 'them' : 'them all'} so
                the start list only has who is here. You can restore anyone on the Entries page.
              </p>
              <ConfirmAction
                action={scratchNoShows}
                fields={{ competition_id: c.id, competition_event_id: selected.id }}
                label={`Scratch the ${missing} not checked in`}
                question={`Scratch ${missing === 1 ? 'this one' : `all ${missing}`}?`}
                confirmLabel="Yes, scratch"
                pendingLabel="Scratching…"
                summary={`everyone in ${label(selected)} who is not checked in`}
              />
            </div>
          )}

          {shown.length === 0 ? (
            <p className="mt-4 text-muted-foreground">Nobody matches “{q}”.</p>
          ) : (
            <ul className="divide-y divide-border">
              {shown.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="w-11 shrink-0 font-display text-[22px] font-bold tabular-nums text-night sm:w-14 sm:text-[24px]">{p.bib ?? '—'}</span>
                    <Avatar src={p.photo} name={p.who.name} className="size-12" />
                    <span className="min-w-0">
                      <span className={p.scratched ? 'flex items-start gap-2 font-semibold leading-snug text-muted-foreground line-through' : 'flex items-start gap-2 font-semibold leading-snug text-night'}>
                        <Flag code={p.who.countryCode} className="mt-1 shrink-0" />
                        <span className={cn('break-words', nameColor(p.who.sex))}>{p.who.name}</span>
                      </span>
                      <span className="block truncate text-[15px] text-muted-foreground">{p.who.detail ?? 'No club'}</span>
                    </span>
                  </span>
                  {p.scratched ? (
                    <span className="shrink-0 text-[15px] font-semibold text-muted-foreground">Scratched</span>
                  ) : canCheck ? (
                    <CheckInButton competitionId={c.id} entryId={p.id} checkedIn={p.in} name={p.who.name} />
                  ) : (
                    <span className="shrink-0 text-[15px] font-semibold text-night">{p.in ? 'Checked in' : 'Not yet'}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  )
}
