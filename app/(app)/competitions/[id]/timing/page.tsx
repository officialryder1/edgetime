import type { Metadata } from 'next'
import { Download } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { TimingImport } from '@/components/competitions/timing-import'
import { PageHeading } from '@/components/site/page-heading'
import { GenderText } from '@/components/ui/gender-text'
import { loadCompetition } from '@/lib/competition-access'
import { loadTimingRaces } from '@/lib/timing-races'

export const metadata: Metadata = { title: 'Timing — EdgeTime' }

const DOWNLOADS = [
  { file: 'lynx.evt', what: 'FinishLynx: races and who is in each, with lanes' },
  { file: 'lynx.ppl', what: 'FinishLynx: athletes by bib number' },
  { file: 'lynx.sch', what: 'FinishLynx: running order of the races' },
  { file: 'argus-start-lists.zip', what: 'Argus: one .par start list per race' },
] as const

/** Start lists out to FinishLynx or Argus and results back in, for the people running the competition. */
export default async function TimingPage({ params }: PageProps<'/competitions/[id]/timing'>) {
  const { id } = await params
  const { supabase, competition: c, org, canManage, canEnterResults, isStaff } = await loadCompetition(id, `/competitions/${id}/timing`)
  if (!isStaff) notFound()
  const { races, withoutBib } = await loadTimingRaces(supabase, c.id)

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="timing" staff={isStaff} manage={canManage} />

      <section aria-labelledby="send" className="mt-10">
        <h2 id="send" className="font-display text-2xl font-bold text-night">
          Send start lists to the timing system
        </h2>
        <p className="mt-2 max-w-[65ch] text-muted-foreground">
          FinishLynx: save the three lynx files into the folder it reads its event files from. Argus: empty its start list folder
          (parfilesdir), then unzip the start lists into it, so no outdated copy of a race is left behind. Download again whenever a start list changes; each race keeps its numbers.
        </p>

        {races.length === 0 ? (
          <p className="mt-6 max-w-[65ch]">
            No race has a start list yet.{' '}
            <Link href={`/competitions/${c.id}/start-lists`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Make the start lists first.
            </Link>{' '}
            Field events are not timed, so they are not sent.
          </p>
        ) : (
          <>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DOWNLOADS.map((d) => (
                <li key={d.file}>
                  <a
                    href={`/competitions/${c.id}/timing/${d.file}`}
                    download
                    className="group flex h-full flex-col rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-sprint-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[17px] font-semibold text-sprint-deep group-hover:underline">{d.file}</span>
                      <Download aria-hidden="true" className="size-5 shrink-0 text-muted-foreground group-hover:text-sprint-deep" strokeWidth={1.75} />
                    </span>
                    <span className="mt-1 text-sm text-muted-foreground">{d.what}</span>
                  </a>
                </li>
              ))}
            </ul>
            {withoutBib > 0 && (
              <p className="mt-4 max-w-[65ch] text-[15px] text-amber-800">
                {withoutBib === 1 ? 'One athlete has' : `${withoutBib} athletes have`} no bib number. The timing system gets no ID for them, so
                their results can only come back by lane, and not at all in races without lanes. Give bibs on the Participants page.
              </p>
            )}

            <details className="mt-6 group/details">
              <summary className="cursor-pointer text-[15px] font-semibold text-sprint-deep">
                Race numbers ({races.length} {races.length === 1 ? 'race' : 'races'})
              </summary>
              <p className="mt-2 max-w-[65ch] text-sm text-muted-foreground">
                The timing system knows each race by event, round and heat. Round numbers are fixed: heats 1, quarterfinals 2, semifinals 3,
                final 4, extra finals 5.
              </p>
              <table className="mt-3 w-full max-w-3xl text-[15px]">
                <thead>
                  <tr className="border-b border-border text-left text-sm text-muted-foreground">
                    <th scope="col" className="py-2 pr-4 font-medium">Race</th>
                    <th scope="col" className="py-2 pr-4 font-medium tabular-nums">Event-round-heat</th>
                    <th scope="col" className="py-2 text-right font-medium">Athletes</th>
                  </tr>
                </thead>
                <tbody>
                  {races.map((r) => (
                    <tr key={r.key} className="border-b border-border/60">
                      <td className="py-2 pr-4">
                        <GenderText>{r.label}</GenderText>
                        {r.heatWord && `, ${r.heatWord}`}
                        {r.official && <span className="ml-2 text-sm text-amber-700">Official</span>}
                      </td>
                      <td className="py-2 pr-4 tabular-nums">
                        {r.event}-{r.round}-{r.heat}
                      </td>
                      <td className="py-2 text-right tabular-nums">{r.athletes.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </section>

      {canEnterResults && (
      <section aria-labelledby="bring" className="mt-14 border-t border-border pt-10">
        <h2 id="bring" className="font-display text-2xl font-bold text-night">
          Bring in results
        </h2>
        <p className="mt-2 mb-6 max-w-[65ch] text-muted-foreground">
          Choose the .lif files FinishLynx saved or the .txt files Argus saved (resfilesdir). You see every result before anything is saved, and saved results stay provisional until
          they are approved.
        </p>
        <TimingImport competitionId={c.id} />
      </section>
      )}
    </main>
  )
}
