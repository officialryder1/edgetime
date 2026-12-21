import type { Metadata } from 'next'
import { Eye, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { copySetup, removeAgeGroup, removeEvent, setEventHidden } from '@/app/(app)/competitions/program-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { AddEventsForm, AgeGroupForm } from '@/components/competitions/program-forms'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { loadCompetition } from '@/lib/competition-access'
import { ageDate, ageDayLabel, CATEGORY_LABEL, categoryOrder, describeAgeRange, eventFor, ROUND_LABEL, roundOrder, SEX_LABEL } from '@/lib/events'

export const metadata: Metadata = { title: 'Events — EdgeTime' }

const SEX_ORDER = { women: 0, men: 1, mixed: 2 } as const

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'event-removed': { tone: 'success', text: 'Event removed, with its rounds.' },
  'event-hidden': { tone: 'success', text: 'Event hidden from the public.' },
  'event-shown': { tone: 'success', text: 'Event is visible to the public again.' },
  'age-group-removed': { tone: 'success', text: 'Age group removed.' },
  'age-group-in-use': { tone: 'error', text: 'That age group still has events. Remove its events first.' },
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
      .select('id, sex, hidden, age_group_id, event_definitions(code, name, category, sort_order), event_rounds(kind)')
      .eq('competition_id', c.id),
    canManage
      ? (() => {
          const q = supabase.from('event_definitions').select('code, name, category, sort_order').order('sort_order')
          return c.profile === 'road_race' ? q.eq('road_race_profile', true) : q
        })()
      : Promise.resolve({ data: [] }),
  ])

  const groupName = new Map((ageGroups ?? []).map((g) => [g.id, g.name]))
  const groupOrder = new Map((ageGroups ?? []).map((g, i) => [g.id, i]))
  const rows = (events ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
    .sort(
      (a, b) =>
        categoryOrder(a.def.category) - categoryOrder(b.def.category) ||
        a.def.sort_order - b.def.sort_order ||
        (groupOrder.get(a.age_group_id ?? '') ?? -1) - (groupOrder.get(b.age_group_id ?? '') ?? -1) ||
        SEX_ORDER[a.sex] - SEX_ORDER[b.sex],
    )
  const byCategory = new Map<string, typeof rows>()
  for (const r of rows) {
    const key = CATEGORY_LABEL[r.def.category]
    byCategory.set(key, [...(byCategory.get(key) ?? []), r])
  }
  const usedGroups = new Set(rows.map((r) => r.age_group_id).filter(Boolean))
  // "Use as template": offered while this meet is still empty, from the organization's other meets that have events.
  const empty = rows.length === 0 && (ageGroups ?? []).length === 0
  const { data: templates } =
    canManage && empty
      ? await supabase
          .from('competitions')
          .select('id, name, starts_at, competition_events!inner(id)')
          .eq('organization_id', org.id)
          .neq('id', c.id)
          .order('starts_at', { ascending: false })
          .limit(1, { foreignTable: 'competition_events' })
      : { data: [] }
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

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

      <section aria-labelledby="age-groups" className="mt-10">
        <h2 id="age-groups" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Age groups
        </h2>
        {ageGroups && ageGroups.length > 0 ? (
          <ul className="divide-y divide-border border-b border-border">
            {ageGroups.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
                <span>
                  <span className="font-semibold text-night">{g.name}</span>
                  <span className="ml-3 text-[15px] text-muted-foreground">{describeAgeRange(g.min_age, g.max_age)}{g.min_age !== null || g.max_age !== null ? ` on ${ageDayLabel(ageDate(c))}` : ''}</span>
                </span>
                {canManage && !usedGroups.has(g.id) && (
                  <ConfirmAction
                    action={removeAgeGroup}
                    fields={{ id: g.id, competition_id: c.id }}
                    label="Remove"
                    question="Remove?"
                    confirmLabel="Yes, remove"
                    pendingLabel="Removing…"
                    summary={`age group ${g.name}`}
                  />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            No age groups, so every event is open to all ages. Add groups such as U18 or U20 if athletes compete by age.
          </p>
        )}
        {canManage && (
          <div className="mt-6">
            <AgeGroupForm competitionId={c.id} taken={(ageGroups ?? []).map((g) => g.name)} />
          </div>
        )}
      </section>

      <section aria-labelledby="events" className="mt-14">
        <h2 id="events" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Events in this competition
          <span className="ml-2 font-display text-[18px] font-semibold not-italic tabular-nums text-muted-foreground">
            {rows.length}
          </span>
        </h2>
        {rows.length === 0 ? (
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            {canManage ? 'None yet. Tick events below to add them.' : 'No events have been added yet.'}
          </p>
        ) : (
          <div className="mt-6 grid gap-8">
            <p className="-mb-4 max-w-[60ch] text-[15px] text-muted-foreground">
              Hidden events stay in the console but don&apos;t appear anywhere on the public site, and athletes can&apos;t ask to enter
              them.
            </p>
            {[...byCategory].map(([category, list]) => (
              <div key={category}>
                <h3 className="text-[17px] font-bold italic text-night">{category}</h3>
                <ul className="mt-2 divide-y divide-border border-y border-border">
                  {list.map((e) => {
                    const group = e.age_group_id ? (groupName.get(e.age_group_id) ?? null) : null
                    const eventLabel = `${e.def.name}, ${SEX_LABEL[e.sex]}${group ? ` ${group}` : ''}`
                    const rounds = [...e.event_rounds].sort((a, b) => roundOrder(a.kind) - roundOrder(b.kind))
                    return (
                      <li
                        key={e.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                      >
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span className="font-semibold text-night">{e.def.name}</span>
                          {e.hidden && (
                            <span className="inline-flex items-center gap-1.5 text-[14px] font-normal text-muted-foreground">
                              <EyeOff aria-hidden className="size-4 shrink-0" />
                              <span className="sm:hidden">Hidden</span>
                              <span className="hidden sm:inline">Hidden from the public</span>
                            </span>
                          )}
                        </span>
                        <span className="col-start-1 text-[15px] text-muted-foreground sm:col-start-auto sm:text-base sm:text-night">
                          {eventFor(e.sex, group)}
                        </span>
                        <span className="col-start-1 text-[15px] text-muted-foreground sm:col-start-auto">
                          {rounds.map((r) => ROUND_LABEL[r.kind]).join(', ')}
                        </span>
                        <span className="col-start-2 row-span-3 row-start-1 justify-self-end sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                          {canManage && (
                            <span className="flex flex-col items-end sm:flex-row sm:items-center sm:gap-1">
                              <form action={setEventHidden}>
                                <input type="hidden" name="id" value={e.id} />
                                <input type="hidden" name="competition_id" value={c.id} />
                                <input type="hidden" name="hidden" value={e.hidden ? 'false' : 'true'} />
                                <Button
                                  type="submit"
                                  size="sm"
                                  variant="ghost"
                                  className="text-muted-foreground"
                                  aria-label={`${e.hidden ? 'Show' : 'Hide'} ${eventLabel} ${e.hidden ? 'to' : 'from'} the public`}
                                >
                                  {e.hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                                  {e.hidden ? 'Show' : 'Hide'}
                                </Button>
                              </form>
                              <ConfirmAction
                                action={removeEvent}
                                fields={{ id: e.id, competition_id: c.id }}
                                label="Remove"
                                question="Remove?"
                                confirmLabel="Yes, remove"
                                pendingLabel="Removing…"
                                summary={eventLabel}
                              />
                            </span>
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {canManage && (
        <section aria-labelledby="add-events" className="mt-14">
          <h2 id="add-events" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Add events
          </h2>
          <p className="mb-6 mt-3 max-w-[60ch] text-muted-foreground">
            {c.profile === 'road_race'
              ? 'This is a road race, so only road, cross country, trail and road walk events are listed.'
              : 'Choose who the events are for, then tick the events.'}
          </p>
          <AddEventsForm
            competitionId={c.id}
            catalogue={(catalogue ?? []).map(({ code, name, category }) => ({ code, name, category }))}
            ageGroups={(ageGroups ?? []).map(({ id: gid, name }) => ({ id: gid, name }))}
          />
        </section>
      )}
    </main>
  )
}
