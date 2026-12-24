import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NUM, PrintSheet, PrintTable, TD, TH } from '@/components/print/print-sheet'
import { Flag } from '@/components/ui/flag'
import { loadCompetition } from '@/lib/competition-access'
import { formatPoints, type MedallistStanding, type PointsStanding } from '@/lib/scoring'
import { loadStandings } from '@/lib/standings'
import { nameColor } from '@/lib/athletes'

export const metadata: Metadata = { title: 'Standings — EdgeTime' }

const MEDAL_HEADS = ['Gold', 'Silver', 'Bronze'] as const

/** Every medal table of the meet (overall, women, men, age groups) and the athletes with the most medals and points, on paper. */
export default async function MedalTablePrintPage({ params }: PageProps<'/competitions/[id]/scoring/print'>) {
  const { id } = await params
  const back = { href: `/competitions/${id}/scoring`, label: 'Back to scoring' }
  const { supabase, competition: c, isStaff } = await loadCompetition(id, `/competitions/${id}/scoring`)
  if (!isStaff) notFound()

  const { data: setting } = await supabase.from('competitions').select('scoring_points').eq('id', c.id).maybeSingle()
  const { tables, medallists, points, finals } = await loadStandings(supabase, c.id, setting?.scoring_points ?? [])
  const subtitle = `${finals} official ${finals === 1 ? 'final' : 'finals'} counted. Teams are ranked by gold, then silver, then bronze; athlete points are added up over all their finals.`

  return (
    <PrintSheet competition={c} back={back} title="Standings" subtitle={subtitle}>
      {finals === 0 ? (
        <p className="mt-4">The standings fill in when the first final is official.</p>
      ) : (
        <>
          {tables.map((t) => (
            <section key={t.key} className="mt-6 break-inside-avoid">
              <h2 className="mb-1.5 text-[18px] font-bold italic">Medal table: {t.title}</h2>
              <PrintTable>
                <thead>
                  <tr>
                    <th className={`${TH} w-[3.5rem]`}>Rank</th>
                    <th className={TH}>Team</th>
                    {MEDAL_HEADS.map((h) => (
                      <th key={h} className={`${TH} w-[4.5rem] text-right`}>
                        {h}
                      </th>
                    ))}
                    <th className={`${TH} w-[4.5rem] text-right`}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {t.teams.map((team) => (
                    <tr key={team.team}>
                      <td className={`${TD} ${NUM} font-bold`}>{team.rank}</td>
                      <td className={`${TD} font-semibold`}>{team.team}</td>
                      {team.medals.map((n, i) => (
                        <td key={i} className={`${TD} ${NUM} text-right ${i === 0 ? 'font-bold' : ''}`}>
                          {n}
                        </td>
                      ))}
                      <td className={`${TD} ${NUM} text-right`}>{team.total}</td>
                    </tr>
                  ))}
                </tbody>
              </PrintTable>
            </section>
          ))}
          <Medallists sex="female" title="Most medals, women" list={medallists.women} />
          <Medallists sex="male" title="Most medals, men" list={medallists.men} />
          <Points sex="female" title="Athlete points, women" list={points.women} />
          <Points sex="male" title="Athlete points, men" list={points.men} />
        </>
      )}
    </PrintSheet>
  )
}

function Medallists({ title, sex, list }: { title: string; sex: 'female' | 'male'; list: MedallistStanding[] }) {
  if (list.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="mb-1.5 text-[18px] font-bold italic">{title}</h2>
      <PrintTable>
        <thead>
          <tr>
            <th className={`${TH} w-[3.5rem]`}>Rank</th>
            <th className={TH}>Name</th>
            <th className={TH}>Club</th>
            {MEDAL_HEADS.map((h) => (
              <th key={h} className={`${TH} w-[4.5rem] text-right`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.athleteId} className="break-inside-avoid">
              <td className={`${TD} ${NUM} font-bold`}>{s.rank}</td>
              <td className={`${TD} font-semibold`}>
                <span className="inline-flex items-center gap-2">
                  <Flag code={s.countryCode} />
                  <span className={nameColor(sex)}>{s.name}</span>
                </span>
              </td>
              <td className={TD}>{s.club ?? 'No club'}</td>
              {s.medals.map((n, i) => (
                <td key={i} className={`${TD} ${NUM} text-right ${i === 0 ? 'font-bold' : ''}`}>
                  {n}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </PrintTable>
    </section>
  )
}

function Points({ title, sex, list }: { title: string; sex: 'female' | 'male'; list: PointsStanding[] }) {
  if (list.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="mb-1.5 text-[18px] font-bold italic">{title}</h2>
      <PrintTable>
        <thead>
          <tr>
            <th className={`${TH} w-[3.5rem]`}>Rank</th>
            <th className={TH}>Name</th>
            <th className={TH}>Club</th>
            <th className={TH}>Points in each final</th>
            <th className={`${TH} w-[4.5rem] text-right`}>Points</th>
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.athleteId} className="break-inside-avoid">
              <td className={`${TD} ${NUM} font-bold`}>{s.rank}</td>
              <td className={`${TD} font-semibold`}>
                <span className="inline-flex items-center gap-2">
                  <Flag code={s.countryCode} />
                  <span className={nameColor(sex)}>{s.name}</span>
                </span>
              </td>
              <td className={TD}>{s.club ?? 'No club'}</td>
              <td className={TD}>{s.events.map((e) => `${e.name}: ${formatPoints(e.points)}`).join(', ')}</td>
              <td className={`${TD} ${NUM} text-right font-bold`}>{formatPoints(s.points)}</td>
            </tr>
          ))}
        </tbody>
      </PrintTable>
    </section>
  )
}
