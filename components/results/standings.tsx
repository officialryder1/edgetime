import Link from 'next/link'
import { Flag } from '@/components/ui/flag'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import type { MedallistStanding, Standings, TeamStanding } from '@/lib/scoring'
import { cn } from '@/lib/utils'
import { nameColor, type AthleteSex } from '@/lib/athletes'

const H2 = 'flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night'
const SHOWN = 10

/**
 * The medal table for teams (one table at a time, chosen with ?table=, so it works without JavaScript) and the
 * athletes with the most medals. Used by the console and the public Standings tab.
 */
export function StandingsView({ standings, table, basePath }: { standings: Standings; table?: string; basePath: string }) {
  const { tables, medallists, finals } = standings
  if (tables.length === 0) {
    return <p className="mt-6 max-w-[60ch] text-[17px] text-muted-foreground">The medal table appears when the first final is official.</p>
  }
  const current = tables.find((t) => t.key === table) ?? tables[0]!

  return (
    <div id="standings" className="mt-6 scroll-mt-4">
      <p className="max-w-[68ch] text-[15px] text-muted-foreground">
        {finals} {finals === 1 ? 'final' : 'finals'} counted. Teams are ranked by gold medals, then silver, then bronze. Only official finals count, athletes who tie for a place both get its medal, and relay medals go to the team only.
      </p>

      <div className="mt-8 grid items-start gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section aria-labelledby="teams">
          <h2 id="teams" className={H2}>
            Medal table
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
                        active ? 'border-night bg-night text-line [--men:#6cc4ff] [--women:#ff9ac6]' : 'border-border text-night hover:bg-ice',
                      )}
                    >
                      <GenderText>{t.title}</GenderText>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
          <Teams teams={current.teams} title={current.title} />
        </section>

        <div className="grid gap-10">
          <Medallists id="medallists-women" title="Most medals, women" sex="female" list={medallists.women} />
          <Medallists id="medallists-men" title="Most medals, men" sex="male" list={medallists.men} />
        </div>
      </div>
    </div>
  )
}

const MEDALS = ['gold', 'silver', 'bronze'] as const
const DOT = ['bg-[#d4a72c]', 'bg-[#a8b0b8]', 'bg-[#b87333]'] as const

// Phones drop the Total column so team names have room.
const COLS = 'grid-cols-[2rem_minmax(0,1fr)_repeat(3,2rem)] sm:grid-cols-[2.25rem_minmax(0,1fr)_repeat(3,3rem)_3.5rem]'

/** Gold, silver and bronze column heads: a coloured dot with the word for screen readers and wide screens. */
function MedalHead({ i }: { i: number }) {
  return (
    <span role="columnheader" className="flex items-center justify-end gap-1.5">
      <span aria-hidden className={cn('size-3 rounded-full', DOT[i])} />
      <span className="sr-only sm:not-sr-only">{MEDALS[i]![0]!.toUpperCase() + MEDALS[i]!.slice(1)}</span>
    </span>
  )
}

function Teams({ teams, title }: { teams: TeamStanding[]; title: string }) {
  return (
    <div className="mt-2" role="table" aria-label={`${title} medal table`}>
      <div role="row" className={cn('grid items-end gap-x-2 border-b border-border py-2 text-[14px] font-semibold text-muted-foreground', COLS)}>
        <span role="columnheader">Rank</span>
        <span role="columnheader">Team</span>
        {MEDALS.map((m, i) => (
          <MedalHead key={m} i={i} />
        ))}
        <span role="columnheader" className="hidden text-right sm:block">
          Total
        </span>
      </div>
      {teams.map((t) => (
        <div key={t.team} role="row" className={cn('grid items-center gap-x-2 border-b border-border py-3', COLS, t.rank === 1 && 'bg-ice/70')}>
          <span role="cell" className="pl-1 font-display text-[22px] font-bold leading-none tabular-nums text-night">
            {t.rank}
          </span>
          <span role="cell" className="min-w-0 break-words font-semibold leading-snug text-night">
            {t.team}
          </span>
          {t.medals.map((n, i) => (
            <span
              key={i}
              role="cell"
              className={cn('text-right font-display tabular-nums', i === 0 ? 'text-[24px] font-bold leading-none text-night' : 'text-[18px] text-night', n === 0 && 'text-muted-foreground')}
            >
              {n}
              <span className="sr-only"> {MEDALS[i]}</span>
            </span>
          ))}
          <span role="cell" className="hidden pr-1 text-right font-display text-[18px] tabular-nums text-muted-foreground sm:block">
            {t.total}
            <span className="sr-only"> medals</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function Medallists({ id, title, sex, list }: { id: string; title: string; sex: AthleteSex; list: MedallistStanding[] }) {
  if (list.length === 0) return null
  const row = (s: MedallistStanding) => (
    <li key={s.athleteId} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3">
      <span className="pl-1 font-display text-[20px] font-bold leading-none tabular-nums text-night">{s.rank}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold text-night">
          <Avatar name={s.name} className="size-8 text-[13px]" />
          <Flag code={s.countryCode} />
          <span className={cn('truncate', nameColor(sex))}>{s.name}</span>
        </span>
        {s.club && <span className="block truncate text-[14px] text-muted-foreground">{s.club}</span>}
      </span>
      <span className="flex items-center gap-3 pr-1">
        {s.medals.map((n, i) =>
          n > 0 ? (
            <span key={i} className="flex items-center gap-1 font-display text-[18px] font-semibold tabular-nums text-night">
              <span aria-hidden className={cn('size-3 rounded-full', DOT[i])} />
              {n}
              <span className="sr-only"> {MEDALS[i]}</span>
            </span>
          ) : null,
        )}
      </span>
    </li>
  )
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={H2}>
        <GenderText>{title}</GenderText>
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
