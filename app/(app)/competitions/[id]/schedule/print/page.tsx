import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EventFacts } from '@/components/competitions/event-facts'
import { NUM, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime, utcToLocal, zoneName } from '@/lib/competitions'
import { ROUND_LABEL } from '@/lib/events'
import { loadRounds } from '@/lib/rounds'

export const metadata: Metadata = { title: 'Schedule — EdgeTime' }

/** The timetable on paper: every round by day and start time, untimed rounds last. */
export default async function SchedulePrintPage({ params }: PageProps<'/competitions/[id]/schedule/print'>) {
  const { id } = await params
  const back = { href: `/competitions/${id}/schedule`, label: 'Back to the schedule' }
  const { supabase, competition: c, isStaff } = await loadCompetition(id, `/competitions/${id}/schedule`)
  if (!isStaff) notFound()

  const tz = c.timezone
  // loadRounds already runs in time order, untimed rounds last.
  const rounds = await loadRounds(supabase, c.id)
  const days = Map.groupBy(rounds, (r) => (r.startsAt ? utcToLocal(r.startsAt, tz).date : 'later'))

  return (
    <PrintSheet competition={c} back={back} title="Schedule" subtitle={`Times are ${zoneName(tz)}.`}>
      {rounds.length === 0 ? (
        <p className="mt-4">There are no events yet.</p>
      ) : (
        [...days].map(([day, list]) => (
          <section key={day} className="mt-6 break-inside-avoid">
            <h2 className="mb-1.5 text-[18px] font-bold italic">{day === 'later' ? 'Time to be confirmed' : formatCompetitionDay(list[0]!.startsAt!, tz)}</h2>
            <PrintTable>
              <thead>
                <tr>
                  <th className={`${TH} w-[5rem]`}>Time</th>
                  <th className={TH}>Event</th>
                  <th className={TH}>Round</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td className={`${TD} ${NUM} font-bold`}>{r.startsAt ? formatCompetitionTime(r.startsAt, tz) : '—'}</td>
                    <td className={`${TD} font-semibold`}>
                      {r.label}
                      <EventFacts {...r.facts} className="text-[13px] text-black" />
                    </td>
                    <td className={TD}>{ROUND_LABEL[r.kind]}</td>
                  </tr>
                ))}
              </tbody>
            </PrintTable>
          </section>
        ))
      )}
    </PrintSheet>
  )
}
