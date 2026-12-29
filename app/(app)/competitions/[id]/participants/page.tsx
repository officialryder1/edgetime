import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { clearBibs } from '@/app/(app)/competitions/entry-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { BibAllocationForm, BibEditor } from '@/components/competitions/entry-forms'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { Flag } from '@/components/ui/flag'
import { FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { allRows } from '@/lib/all-rows'
import { athletePhotos } from '@/lib/photos'
import { ATHLETE_SEX_LABEL, nameColor } from '@/lib/athletes'
import { loadBibList } from '@/lib/bib-list'
import { loadBibs } from '@/lib/bibs'
import { loadCompetition } from '@/lib/competition-access'
import { compareKeys, eventFor, eventKey } from '@/lib/events'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Participants — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'bibs-cleared': { tone: 'success', text: 'All bib numbers cleared.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

export default async function ParticipantsPage({ params, searchParams }: PageProps<'/competitions/[id]/participants'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff, isPlatformAdmin } = await loadCompetition(id, `/competitions/${id}/participants`)
  if (!isStaff) notFound()

  const [entries, bibOf] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from('entries')
        .select(
          'competition_event_id, competition_events(sex, age_group_id, age_groups(name, sort_order), event_definitions(name, category, sort_order))',
        )
        .eq('competition_id', c.id)
        .order('id')
        .range(from, to),
    ),
    loadBibs(supabase, c.id),
  ])

  // Age groups that have entries, for numbering one group at a time (relay-only groups are left out).
  const groupMap = new Map<string, { id: string; name: string; order: number }>()
  for (const e of entries) {
    const ev = e.competition_events
    if (ev?.age_group_id && ev.age_groups) groupMap.set(ev.age_group_id, { id: ev.age_group_id, name: ev.age_groups.name, order: ev.age_groups.sort_order })
  }
  const ageGroups = [...groupMap.values()].sort((a, b) => a.order - b.order).map(({ id, name }) => ({ id, name }))
  const [people, photos] = await Promise.all([loadBibList(supabase, c.id), athletePhotos(supabase, org.id)])

  // Filter options come from what is entered, so every choice shows somebody.
  const clubOptions = [...new Map(people.filter((p) => p.clubId).map((p) => [p.clubId!, p.club!])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  )
  const eventOptions = [
    ...new Map(
      entries.flatMap((e) =>
        e.competition_events?.event_definitions
          ? [[e.competition_event_id, { label: `${e.competition_events.event_definitions.name}, ${eventFor(e.competition_events.sex, e.competition_events.age_groups?.name ?? null)}`, order: eventKey(e.competition_events) }] as const]
          : [],
      ),
    ).entries(),
  ].sort((a, b) => compareKeys(a[1].order, b[1].order))

  const club = typeof query.club === 'string' ? query.club : ''
  const event = typeof query.event === 'string' ? query.event : ''
  const sort = query.sort === 'name' ? 'name' : 'bib'
  const all = people
  const list = all
    .filter((p) => (!club || p.clubId === club) && (!event || p.events.some((e) => e.id === event)))
    .sort((a, b) =>
      sort === 'bib'
        ? (a.bib ?? Infinity) - (b.bib ?? Infinity) || a.name.localeCompare(b.name)
        : a.lastName.localeCompare(b.lastName) || a.name.localeCompare(b.name),
    )

  const withBib = all.filter((p) => p.bib !== null).length
  const maxBib = Math.max(0, ...bibOf.values())
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined
  const filtered = Boolean(club || event)

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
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
      <CompetitionTabs id={c.id} current="participants" staff={isStaff} manage={canManage} />

      {all.length === 0 ? (
        <p className="mt-10 max-w-[60ch] text-muted-foreground">
          Nobody is entered yet.{' '}
          <Link href={`/competitions/${c.id}/entries`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Enter athletes event by event.
          </Link>
        </p>
      ) : (
        <>
          <dl className="mt-8 grid grid-cols-3 gap-x-8 gap-y-3 sm:max-w-lg">
            <div>
              <dt className="text-sm font-medium text-muted-foreground">Athletes</dt>
              <dd className="font-display text-[30px] font-bold tabular-nums leading-tight text-night">{all.length}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-muted-foreground">Entries</dt>
              <dd className="font-display text-[30px] font-bold tabular-nums leading-tight text-night">{entries.length}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-muted-foreground">With a bib</dt>
              <dd className="font-display text-[30px] font-bold tabular-nums leading-tight text-night">
                {withBib}
                <span className="text-[18px] text-muted-foreground"> of {all.length}</span>
              </dd>
            </div>
          </dl>

          {canManage && (
          <section aria-labelledby="bibs" className="mt-10 rounded-md border border-border p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="bibs" className="text-[18px] font-bold italic text-night">
                Bib numbers
              </h2>
              {withBib > 0 && (
                <ConfirmAction
                  prominent
                  action={clearBibs}
                  fields={{ competition_id: c.id }}
                  label="Clear all bib numbers"
                  question={`Clear all ${withBib}?`}
                  confirmLabel="Yes, clear them"
                  pendingLabel="Clearing…"
                  summary={`every bib number in ${c.name}`}
                />
              )}
            </div>
            <BibAllocationForm competitionId={c.id} numbered={withBib} highest={maxBib} ageGroups={ageGroups} />
          </section>
          )}

          <section aria-labelledby="everyone" className="mt-12">
            <h2 id="everyone" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
              Everyone entered
            </h2>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
              <Link href={`/competitions/${c.id}/participants/print`} className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                Print bib list
              </Link>
              {isPlatformAdmin && (
                <a href={`/competitions/${c.id}/participants/bibs.csv`} download className="text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Bib list (CSV)
                </a>
              )}
            </p>
            {canManage && <p className="mt-3 text-[15px] text-muted-foreground">A bib number saves when you leave its box, and Enter takes you to the next athlete.</p>}
            <form className="mt-5 flex flex-wrap items-end gap-3" action={`/competitions/${c.id}/participants`}>
              {clubOptions.length > 0 && (
                <div className="grid min-w-0 basis-52 gap-1.5">
                  <label htmlFor="club" className="text-[15px] font-semibold text-night">
                    Club
                  </label>
                  <Select id="club" name="club" defaultValue={club}>
                    <option value="">All clubs</option>
                    {clubOptions.map(([cid, name]) => (
                      <option key={cid} value={cid}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="grid min-w-0 basis-60 gap-1.5">
                <label htmlFor="event" className="text-[15px] font-semibold text-night">
                  Event
                </label>
                <Select id="event" name="event" defaultValue={event}>
                  <option value="">All events</option>
                  {eventOptions.map(([eid, e]) => (
                    <option key={eid} value={eid}>
                      {e.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid basis-36 gap-1.5">
                <label htmlFor="sort" className="text-[15px] font-semibold text-night">
                  Sort by
                </label>
                <Select id="sort" name="sort" defaultValue={sort}>
                  <option value="bib">Bib</option>
                  <option value="name">Last name</option>
                </Select>
              </div>
              <Button type="submit" variant="outline">
                Show
              </Button>
              {filtered && (
                <Link href={`/competitions/${c.id}/participants`} className="pb-2.5 text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Show everyone
                </Link>
              )}
            </form>

            {list.length === 0 ? (
              <p className="mt-4 text-muted-foreground">Nobody matches.</p>
            ) : (
              <ol className="mt-5 divide-y divide-border border-y border-border">
                {list.map((p) => (
                  <li key={p.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-1 py-3 sm:grid-cols-[9.5rem_minmax(0,16rem)_minmax(0,1fr)]">
                    {canManage ? (
                      <BibEditor competitionId={c.id} athleteId={p.id} number={p.bib} label={p.name} />
                    ) : (
                      <span className="pt-1.5 font-display text-[18px] font-bold tabular-nums text-night">
                        {p.bib ?? <span className="text-muted-foreground">—</span>}
                      </span>
                    )}
                    <span className="min-w-0 pt-1.5">
                      <span className="flex items-center gap-2 font-semibold text-night">
                        <Avatar src={photos.get(p.id)} name={p.name} className="size-8 text-[13px]" />
                        <Flag code={p.countryCode} />
                        <span className={cn('truncate', nameColor(p.sex))}>{p.name}</span>
                      </span>
                      <span className="block truncate text-[15px] text-muted-foreground">
                        <GenderText>{ATHLETE_SEX_LABEL[p.sex]}</GenderText>
                        {p.club ? `, ${p.club}` : ''}
                      </span>
                    </span>
                    <span className="col-start-2 text-[15px] text-night sm:col-start-auto sm:pt-1.5">
                      {p.events.map((e, i) => (
                        <span key={e.id} className={e.scratched ? 'text-muted-foreground line-through' : undefined}>
                          {i > 0 && ', '}
                          {e.label}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </main>
  )
}
