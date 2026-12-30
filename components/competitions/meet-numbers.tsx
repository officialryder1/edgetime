import Link from 'next/link'
import { DOT, H2, MEDALS, Teams } from '@/components/results/standings'
import { Avatar } from '@/components/ui/avatar'
import { Flag } from '@/components/ui/flag'
import { GenderText } from '@/components/ui/gender-text'
import { listName, nameColor } from '@/lib/athletes'
import type { MedalDay, Placed, TeamNumbers } from '@/lib/scoring'
import { cn } from '@/lib/utils'

const SHOWN = 10

/** What each team brought to the meet, and how many of its athletes won a medal. */
export function TeamNumbersTable({ rows, byTeams }: { rows: TeamNumbers[]; byTeams: boolean }) {
  if (rows.length === 0) return null
  const table = (list: TeamNumbers[], head: boolean) => (
    <table className="w-full table-fixed text-left">
      <thead className={head ? 'text-[14px] text-muted-foreground' : 'sr-only'}>
        <tr className="border-b border-border">
          <th className="py-2 font-semibold">Team</th>
          {['Events', 'Athletes', 'Medallists'].map((h) => (
            <th key={h} className="w-[4.75rem] py-2 text-right font-semibold sm:w-28">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {list.map((t) => (
          <tr key={t.team} className="border-b border-border">
            <th scope="row" className="break-words py-2.5 pr-2 font-semibold leading-snug text-night">
              {t.team}
            </th>
            {[t.events, t.athletes, t.medallists].map((n, i) => (
              <td key={i} className="w-[4.75rem] py-2.5 text-right font-display text-[18px] tabular-nums text-night sm:w-28">
                {n}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
  return (
    <section aria-labelledby="per-team" className="mt-10">
      <h2 id="per-team" className={H2}>
        {byTeams ? 'Each team in numbers' : 'Each club in numbers'}
      </h2>
      <p className="mt-2 max-w-[65ch] text-[15px] text-muted-foreground">
        Events they entered, their athletes, and how many different athletes won a medal in an official final.
      </p>
      {table(rows.slice(0, SHOWN), true)}
      {rows.length > SHOWN && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium text-sprint-deep">Show the other {rows.length - SHOWN}</summary>
          {table(rows.slice(SHOWN), false)}
        </details>
      )}
    </section>
  )
}

type Day = Omit<MedalDay, 'finals'> & { date: string | null; finals: (MedalDay['finals'][number] & { label: string })[] }

/** The medals of one day at a time, chosen with ?day=: the teams' medals, then who won them in each final. */
export function MedalDays({ days, chosen, basePath }: { days: Day[]; chosen?: string; basePath: string }) {
  const key = (d: Day) => String(d.day ?? 'none')
  const title = (d: Day) => (d.day === null ? 'No day set' : `Day ${d.day}`)
  const current = days.find((d) => key(d) === chosen) ?? days[0]!
  return (
    <section id="by-day" aria-labelledby="by-day-title" className="mt-14 scroll-mt-4">
      <h2 id="by-day-title" className={H2}>
        Medals by day
      </h2>
      <nav aria-label="Day" className="mt-3">
        <ul className="flex flex-wrap gap-2">
          {days.map((d) => (
            <li key={key(d)}>
              <Link
                href={`${basePath}?day=${key(d)}#by-day`}
                scroll={false}
                aria-current={d === current ? 'true' : undefined}
                className={cn(
                  'flex min-h-11 items-center rounded-md border px-4 text-[16px] font-semibold transition-colors',
                  d === current ? 'border-night bg-night text-line' : 'border-border text-night hover:bg-ice',
                )}
              >
                {title(d)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mt-3 text-[15px] text-muted-foreground">{current.date ?? 'These finals have no start time. Set one on the Schedule page and they move to their day.'}</p>
      <div className="mt-2 grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">
        {current.teams.length > 0 ? <Teams teams={current.teams} title={title(current)} /> : <p className="text-[15px] text-muted-foreground">No team won a medal.</p>}
        <ul className="grid gap-6">
          {current.finals.map((f) => (
            <li key={f.roundId}>
              <h3 className="border-b border-border pb-1.5 text-[17px] font-semibold text-night">
                <GenderText>{f.label}</GenderText>
              </h3>
              <ul>
                {f.medals.map((m) => (
                  <Winner key={m.entry_id} m={m} />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Winner({ m }: { m: Placed }) {
  const name = m.athlete_id ? listName(m.first_name ?? '', m.last_name ?? '') : (m.team_name ?? m.club ?? 'Relay team')
  const sex = m.sex === 'mixed' ? null : m.sex === 'women' ? 'female' : 'male'
  return (
    <li className="flex items-center gap-3 py-2">
      <span aria-hidden className={cn('size-3.5 shrink-0 rounded-full', DOT[m.place - 1])} />
      <span className="sr-only">{MEDALS[m.place - 1]}</span>
      {m.athlete_id && <Avatar name={name} className="size-8 text-[13px]" />}
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold text-night">
          <Flag code={m.country_code} />
          <span className={cn('truncate', m.athlete_id && nameColor(sex))}>{name}</span>
        </span>
        {m.club && m.club !== name && <span className="block truncate text-[14px] text-muted-foreground">{m.club}</span>}
      </span>
    </li>
  )
}
