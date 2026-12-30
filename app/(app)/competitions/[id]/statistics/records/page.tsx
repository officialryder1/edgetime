import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { removeRecord } from '@/app/(app)/competitions/record-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { RecordForm } from '@/components/competitions/record-form'
import { StatisticsViews } from '@/components/competitions/statistics-views'
import { PageHeading } from '@/components/site/page-heading'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { GenderText } from '@/components/ui/gender-text'
import { loadCompetition } from '@/lib/competition-access'
import { compareEvents, eventFor } from '@/lib/events'
import { RECORD_KINDS } from '@/lib/records'
import { MARK_EXAMPLE, formatMark, type ResultKind } from '@/lib/results'

export const metadata: Metadata = { title: 'Records — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  removed: { tone: 'success', text: 'Record removed.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

/** The records each event's results are measured against; a result that beats one is flagged MR, NR and so on. */
export default async function RecordsPage({ params, searchParams }: PageProps<'/competitions/[id]/statistics/records'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/statistics/records`)
  if (!isStaff) notFound()

  const [{ data: events }, { data: records }] = await Promise.all([
    supabase
      .from('competition_events')
      .select('id, sex, age_groups(name, sort_order), event_definitions(name, category, sort_order, result_type)')
      .eq('competition_id', c.id),
    supabase.from('competition_records').select('id, competition_event_id, kind, mark, holder, year').eq('competition_id', c.id),
  ])
  const rows = (events ?? [])
    .flatMap((e) => (e.event_definitions ? [{ ...e, def: e.event_definitions }] : []))
    .sort(compareEvents)
  const order = (k: string) => RECORD_KINDS.findIndex((x) => x.kind === k)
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
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="statistics" staff={isStaff} manage={canManage} />
      <StatisticsViews id={c.id} current="records" />

      <h2 className="mt-8 text-[22px] font-bold italic text-night">Records</h2>
      <p className="mt-2 max-w-[65ch] text-[16px] text-muted-foreground">
        A result that beats a record is flagged on the results, the public page and the printed sheets (MR for a meet
        record, NR for a national record and so on); one that equals it gets =MR. Marks helped by too much wind never count.
      </p>

      {rows.length === 0 ? (
        <p className="mt-6 text-muted-foreground">
          No events yet.{' '}
          <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Add events first.
          </Link>
        </p>
      ) : (
        <div className="mt-8 grid gap-8">
          {rows.map((e) => {
            const kind = e.def.result_type as ResultKind
            const own = (records ?? []).filter((r) => r.competition_event_id === e.id).sort((a, b) => order(a.kind) - order(b.kind))
            return (
              <section key={e.id} aria-labelledby={`ev-${e.id}`} className="border-t border-border pt-5">
                <h3 id={`ev-${e.id}`} className="text-[19px] font-bold italic text-night">
                  {e.def.name}, <GenderText>{eventFor(e.sex, e.age_groups?.name ?? null)}</GenderText>
                </h3>
                {own.length > 0 ? (
                  <ul className="mt-2 divide-y divide-border">
                    {own.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
                        <span className="flex flex-wrap items-baseline gap-x-3">
                          <abbr title={RECORD_KINDS.find((k) => k.kind === r.kind)?.label} className="w-9 font-bold text-sprint-deep no-underline">
                            {r.kind}
                          </abbr>
                          <span className="font-display text-[20px] font-semibold tabular-nums text-night">{formatMark(r.mark, kind)}</span>
                          <span className="text-[15px] text-muted-foreground">{[r.holder, r.year].filter(Boolean).join(', ')}</span>
                        </span>
                        {canManage && (
                          <ConfirmAction
                            action={removeRecord}
                            fields={{ id: r.id, competition_id: c.id }}
                            label="Remove"
                            question="Remove?"
                            confirmLabel="Yes, remove"
                            pendingLabel="Removing…"
                            summary={`${r.kind} for ${e.def.name}`}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[15px] text-muted-foreground">No records yet.</p>
                )}
                {canManage && <RecordForm competitionId={c.id} eventId={e.id} taken={own.map((r) => r.kind)} example={MARK_EXAMPLE[kind]} />}
              </section>
            )
          })}
        </div>
      )}
    </main>
  )
}
