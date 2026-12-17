import Link from 'next/link'
import { Flag } from '@/components/ui/flag'
import { formatPoints, type ScorerStanding, type Standings, type TeamStanding } from '@/lib/scoring'
import { cn } from '@/lib/utils'

const H2 = 'flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night'
const SHOWN = 10

/**
 * Team standings (one table at a time, chosen with ?table=, so it works without JavaScript) and the top individual
 * scorers. Used by the console and the public Standings tab.
 */
export function StandingsView({ standings, table, basePath }: { standings: Standings; table?: string; basePath: string }) {
  const { tables, scorers, finals } = standings
  if (tables.length === 0) {
    return <p className="mt-6 max-w-[60ch] text-[17px] text-muted-foreground">Standings appear when the first final is official.</p>
  }
  const current = tables.find((t) => t.key === table) ?? tables[0]!

  return (
    <div id="standings" className="mt-6 scroll-mt-4">
      <p className="max-w-[68ch] text-[15px] text-muted-foreground">
        {finals} {finals === 1 ? 'final' : 'finals'} counted. Only official finals score, athletes who tie share their points, and relays score for the team only.
      </p>

      <div className="mt-8 grid items-start gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section aria-labelledby="teams">
          <h2 id="teams" className={H2}>
            Team standings
          </h2>
          <nav aria-label="Standings table" className="mt-3">
            <ul className="flex flex-wrap gap-2">
              {tables.map((t) => {
                const active = t.key === current.key
                return (
                  <li key={t.key}>
                    <Link
                      href={`${basePath}?table=${encodeURIComponent(t.key)}#standings`}
                      scroll={false}
                      aria-current={active ? 'true' : undefined}
                      className={cn(
                        'flex min-h-11 items-center rounded-md border px-4 text-[16px] font-semibold transition-colors',
                        active ? 'border-night bg-night text-line' : 'border-border text-night hover:bg-ice',
                      )}
                    >
                      {t.title}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
          <Teams teams={current.teams} title={current.title} />
        </section>

        <div className="grid gap-10">
          <Scorers id="scorers-women" title="Top women" list={scorers.women} />
          <Scorers id="scorers-men" title="Top men" list={scorers.men} />
        </div>
      </div>
    </div>
  )
}

const MEDALS = ['gold', 'silver', 'bronze'] as const

function Teams({ teams, title }: { teams: TeamStanding[]; title: string }) {
  return (
    <div className="mt-2" role="table" aria-label={`${title} team standings`}>
      <div role="row" className="grid grid-cols-[2.25rem_minmax(0,1fr)_3.5rem] items-end gap-x-3 border-b border-border py-2 text-[14px] font-semibold text-muted-foreground sm:grid-cols-[2.25rem_minmax(0,1fr)_repeat(3,2.75rem)_4rem]">
        <span role="columnheader">Rank</span>
        <span role="columnheader">Team</span>
        {MEDALS.map((m) => (
          <span key={m} role="columnheader" className="hidden text-right sm:block">
            {m[0]!.toUpperCase() + m.slice(1)}
          </span>
        ))}
        <span role="columnheader" className="text-right">
          Points
        </span>
      </div>
      {teams.map((t) => (
        <div
          key={t.team}
          role="row"
          className={cn(
            'grid grid-cols-[2.25rem_minmax(0,1fr)_3.5rem] items-center gap-x-3 border-b border-border py-3 sm:grid-cols-[2.25rem_minmax(0,1fr)_repeat(3,2.75rem)_4rem]',
            t.rank === 1 && 'bg-ice/70',
          )}
        >
          <span role="cell" className="pl-1 font-display text-[22px] font-bold leading-none tabular-nums text-night">
            {t.rank}
          </span>
          <span role="cell" className="min-w-0">
            <span className="block truncate font-semibold text-night">{t.team}</span>
            <span className="block text-[14px] text-muted-foreground sm:hidden">
              {t.medals.map((n, i) => `${n} ${MEDALS[i]}`).join(', ')}
            </span>
          </span>
          {t.medals.map((n, i) => (
            <span key={i} role="cell" className="hidden text-right font-display text-[18px] tabular-nums text-night sm:block">
              {n}
              <span className="sr-only"> {MEDALS[i]}</span>
            </span>
          ))}
          <span role="cell" className="pr-1 text-right font-display text-[28px] font-bold leading-none tabular-nums text-night">
            {formatPoints(t.points)}
          </span>
        </div>
      ))}
    </div>
  )
}

function Scorers({ id, title, list }: { id: string; title: string; list: ScorerStanding[] }) {
  if (list.length === 0) return null
  const row = (s: ScorerStanding) => (
    <li key={s.athleteId} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3">
      <span className="pl-1 font-display text-[20px] font-bold leading-none tabular-nums text-night">{s.rank}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold text-night">
          <Flag code={s.countryCode} />
          <span className="truncate">{s.name}</span>
        </span>
        <span className="block truncate text-[14px] text-muted-foreground">
          {s.club ? `${s.club}, ` : ''}
          {s.events} {s.events === 1 ? 'event' : 'events'}
        </span>
      </span>
      <span className="pr-1 text-right font-display text-[24px] font-bold leading-none tabular-nums text-night">
        {formatPoints(s.points)}
        <span className="sr-only"> points</span>
      </span>
    </li>
  )
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={H2}>
        {title}
      </h2>
      <ol className="divide-y divide-border border-b border-border">{list.slice(0, SHOWN).map(row)}</ol>
      {list.length > SHOWN && (
        <details className="group">
          <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep group-open:hidden">Show all {list.length}</summary>
          <ol className="divide-y divide-border border-b border-border">{list.slice(SHOWN).map(row)}</ol>
        </details>
      )}
    </section>
  )
}
