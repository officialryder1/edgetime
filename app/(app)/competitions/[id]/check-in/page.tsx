import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setCheckInMode } from '@/app/(app)/competitions/check-in-actions'
import { CheckInBoard } from '@/components/competitions/check-in-board'
import { CheckInTimes } from '@/components/competitions/check-in-times'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { DeskHeader } from '@/components/competitions/desk-header'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { LiveRefresh } from '@/components/ui/live-refresh'
import { checkInRows } from '@/lib/check-in-rows'
import { loadCompetition } from '@/lib/competition-access'

export const metadata: Metadata = { title: 'Check-in — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  on: { tone: 'success', text: 'Check-in is on. First rounds are now seeded only from athletes marked here.' },
  off: { tone: 'success', text: 'Check-in is off. Everyone entered is seeded, except those marked absent.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission to change this competition.' },
}

/** The call room: find athletes by event, name, bib or club, and tap them in. */
export default async function CheckInPage({ params, searchParams }: PageProps<'/competitions/[id]/check-in'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, forEvent, desk, isStaff } = await loadCompetition(id, `/competitions/${id}/check-in`)
  if (!isStaff) notFound()

  const [{ data: setting }, { events, withEntries: all, entries }] = await Promise.all([
    supabase.from('competitions').select('check_in').eq('id', c.id).maybeSingle(),
    checkInRows(supabase, c),
  ])
  const on = setting?.check_in ?? false
  const withEntries = all
    .map((e) => {
      const { canCheckIn, canApprove, canEnterResults } = forEvent(e.id)
      return { ...e, canCheckIn, anyTime: canApprove, results: canEnterResults ? `/competitions/${c.id}/results?event=${e.id}` : null }
    })
    .filter((e) => !desk || e.canCheckIn)
  const shown = new Set(withEntries.map((e) => e.id))
  const renderedAt = new Date()
  const scratchedNow = Number(query.n)
  const notice =
    query.notice === 'no-shows' && Number.isInteger(scratchedNow)
      ? {
          tone: 'success' as const,
          text:
            scratchedNow === 0
              ? 'Nobody to scratch: everyone left in this event is marked here.'
              : `Scratched ${scratchedNow} ${scratchedNow === 1 ? 'entry' : 'entries'} not marked here. Restore anyone on the Entries page.`,
        }
      : typeof query.notice === 'string'
        ? NOTICES[query.notice]
        : undefined

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {!desk && (
        <p className="crumb mb-4 text-[15px]">
          <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            {org.name}
          </Link>
        </p>
      )}
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      {desk ? (
        <DeskHeader competition={c} desk={desk} current="/check-in" />
      ) : (
        <>
          <PageHeading title={c.name} />
          <CompetitionTabs id={c.id} current="check-in" staff={isStaff} manage={canManage} />
        </>
      )}

      {!desk && (
        <section aria-labelledby="mode" className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-line px-5 py-4">
          <div className="max-w-[55ch]">
            <h2 id="mode" className="font-semibold text-night">
              Check-in is {on ? 'on' : 'off'}
            </h2>
            <p className="text-[15px] text-muted-foreground">
              {on
                ? 'First rounds are seeded only from athletes marked here. Everyone else is left off the start list.'
                : 'Everyone entered is seeded, except those marked absent. Turn check-in on to seed only athletes marked here.'}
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
      )}

      {canManage && events.length > 0 && <CheckInTimes competitionId={c.id} events={events} />}

      {withEntries.length === 0 ? (
        <p className="mt-8 text-muted-foreground">{desk ? 'Nobody is entered in your events yet.' : 'Nobody is entered yet.'}</p>
      ) : (
        <>
          <CheckInBoard
            competitionId={c.id}
            events={withEntries}
            entries={entries.filter((p) => shown.has(p.eventId))}
            now={renderedAt.getTime()}
            on={on}
            canManage={canManage}
            first={withEntries.find((e) => e.id === query.event)?.id ?? null}
          />
          <div className="mt-6">
            <LiveRefresh renderedAt={renderedAt.toISOString()} timeZone={c.timezone} />
          </div>
        </>
      )}
    </main>
  )
}
