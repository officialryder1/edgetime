import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NUM, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { Flag } from '@/components/ui/flag'
import { nameColor } from '@/lib/athletes'
import { byPerson, sortEvents } from '@/lib/check-in'
import { checkInRows } from '@/lib/check-in-rows'
import { loadCompetition } from '@/lib/competition-access'
import { formatCompetitionDay, formatCompetitionTime } from '@/lib/competitions'

export const metadata: Metadata = { title: 'Checked-in athletes — EdgeTime' }

/** Who is checked in: ?event=<id> for one event, otherwise every event with someone here, each on its own page. */
export default async function CheckInPrintPage({ params, searchParams }: PageProps<'/competitions/[id]/check-in/print'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, desk, forEvent, isStaff } = await loadCompetition(id, `/competitions/${id}/check-in/print`)
  if (!isStaff) notFound()

  const { withEntries: all, entries } = await checkInRows(supabase, c)
  const withEntries = all.filter((e) => !desk || forEvent(e.id).canCheckIn)
  const now = new Date().toISOString()
  const one = withEntries.find((e) => e.id === query.event)
  const sheets = (one ? [one] : sortEvents(withEntries, 'start')).map((e) => {
    const active = entries.filter((p) => p.eventId === e.id && !p.scratched)
    // A relay team stands for itself: its person is its entry, and it has no bib.
    const here = byPerson(active.filter((p) => p.mark === 'in'), withEntries, 'list').map((p) => p.entries[0]!)
    const absent = active.filter((p) => p.mark === 'absent').length
    return { ...e, here, absent, unmarked: active.length - here.length - absent, relay: here.some((p) => p.personId === p.id) }
  })
  const shown = one ? sheets : sheets.filter((e) => e.here.length > 0)

  return (
    <PrintSheet
      competition={c}
      back={{ href: `/competitions/${id}/check-in${one ? `?event=${one.id}` : ''}`, label: 'Back to check-in' }}
      title="Checked-in athletes"
      subtitle={`As of ${formatCompetitionDay(now, c.timezone)}, ${formatCompetitionTime(now, c.timezone)}`}
    >
      {shown.length === 0 ? (
        <p className="mt-4">Nobody is checked in yet.</p>
      ) : (
        shown.map((e, i) => (
          <section key={e.id} className={i > 0 ? 'mt-10 break-before-page print:mt-0' : 'mt-6'}>
            <h2 className="mb-2 font-display text-[22px] font-bold italic leading-tight">
              {e.label}
              <span className={`${NUM} block text-[14px] font-semibold not-italic`}>
                {[
                  e.startTime ? `${e.day}, ${e.startTime}` : 'No start time yet',
                  `${e.here.length} here`,
                  e.absent > 0 && `${e.absent} absent`,
                  e.unmarked > 0 && `${e.unmarked} not marked`,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </h2>
            {e.here.length === 0 ? (
              <p>Nobody is checked in yet.</p>
            ) : (
              <PrintTable>
                <thead>
                  <tr>
                    <th className={TH}>No.</th>
                    {!e.relay && <th className={TH}>Bib</th>}
                    <th className={TH}>{e.relay ? 'Team' : 'Name'}</th>
                    <th className={TH}>{e.relay ? 'Runners' : 'Club'}</th>
                  </tr>
                </thead>
                <tbody>
                  {e.here.map((p, n) => (
                    <tr key={p.id} className="break-inside-avoid">
                      <td className={`${TD} ${NUM}`}>{n + 1}</td>
                      {!e.relay && <td className={`${TD} ${NUM} font-bold`}>{p.bib ?? '—'}</td>}
                      <td className={`${TD} font-semibold`}>
                        <span className="inline-flex items-center gap-2">
                          <Flag code={p.countryCode} />
                          <span className={nameColor(p.sex)}>{p.name}</span>
                        </span>
                      </td>
                      <td className={TD}>{p.detail ?? 'No club'}</td>
                    </tr>
                  ))}
                </tbody>
              </PrintTable>
            )}
          </section>
        ))
      )}
    </PrintSheet>
  )
}
