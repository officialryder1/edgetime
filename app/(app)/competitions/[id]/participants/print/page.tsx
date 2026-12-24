import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NUM, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { Flag } from '@/components/ui/flag'
import { loadBibList } from '@/lib/bib-list'
import { loadCompetition } from '@/lib/competition-access'
import { nameColor } from '@/lib/athletes'

export const metadata: Metadata = { title: 'Bib list — EdgeTime' }

export default async function BibSheetPage({ params }: PageProps<'/competitions/[id]/participants/print'>) {
  const { id } = await params
  const { supabase, competition: c, isStaff } = await loadCompetition(id, `/competitions/${id}/participants`)
  if (!isStaff) notFound()

  const people = await loadBibList(supabase, c.id)
  const unnumbered = people.filter((p) => p.bib === null).length

  return (
    <PrintSheet
      competition={c}
      back={{ href: `/competitions/${id}/participants`, label: 'Back to participants' }}
      title="Bib list"
      subtitle={`${people.length} ${people.length === 1 ? 'athlete' : 'athletes'}${unnumbered > 0 ? `, ${unnumbered} without a bib at the end` : ''}`}
    >
      {people.length === 0 ? (
        <p className="mt-4">Nobody is entered yet.</p>
      ) : (
        <div className="mt-5">
          <PrintTable>
            <thead>
              <tr>
                <th className={TH}>Bib</th>
                <th className={TH}>Name</th>
                <th className={TH}>Club</th>
                <th className={TH}>Events</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="break-inside-avoid">
                  <td className={`${TD} ${NUM} font-bold`}>{p.bib ?? '—'}</td>
                  <td className={`${TD} font-semibold`}>
                    <span className="inline-flex items-center gap-2">
                      <Flag code={p.countryCode} />
                      <span className={nameColor(p.sex)}>{p.name}</span>
                    </span>
                  </td>
                  <td className={TD}>{p.club ?? 'No club'}</td>
                  <td className={TD}>
                    {p.events.map((e, i) => (
                      <span key={e.id} className={e.scratched ? 'text-black/60 line-through' : undefined}>
                        {i > 0 && ', '}
                        {e.label}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </PrintTable>
        </div>
      )}
    </PrintSheet>
  )
}
