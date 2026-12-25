import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { Flag } from '@/components/ui/flag'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { athletePhotos } from '@/lib/photos'
import { RELAY_LEGS, listName, nameColor } from '@/lib/athletes'
import { loadCompetition } from '@/lib/competition-access'
import { compareEvents, eventFor } from '@/lib/events'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Relays — EdgeTime' }


/**
 * Every relay team of the meet on one page, relay by relay: its runners in running order with their bibs, its
 * reserves and the meet team it runs for. Teams are entered and changed on the Entries tab; this page only reads.
 */
export default async function RelaysPage({ params }: PageProps<'/competitions/[id]/relays'>) {
  const { id } = await params
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/relays`)
  if (!isStaff) notFound()

  const [{ data: eventRows }, { data: bibs }, { data: members }, { data: meetTeams }, { count: waiting }, photos] = await Promise.all([
    supabase
      .from('competition_events')
      .select(
        'id, sex, age_groups(name, sort_order), event_definitions!inner(name, category, sort_order), entries(id, status, team_name, relay_members(leg, athlete_id, athletes(first_name, last_name, sex, country_code)))',
      )
      .eq('competition_id', c.id)
      .eq('event_definitions.category', 'relay'),
    supabase.from('bibs').select('athlete_id, number').eq('competition_id', c.id),
    supabase.from('team_members').select('athlete_id, team_id').eq('competition_id', c.id),
    supabase.from('competition_teams').select('id, name').eq('competition_id', c.id),
    supabase
      .from('registrations')
      .select('id', { count: 'exact', head: true })
      .eq('competition_id', c.id)
      .eq('status', 'pending')
      .not('team_name', 'is', null),
    athletePhotos(supabase, org.id),
  ])
  const bibOf = new Map((bibs ?? []).map((b) => [b.athlete_id, b.number]))
  const teamOf = new Map((members ?? []).map((m) => [m.athlete_id, m.team_id]))
  const teamName = new Map((meetTeams ?? []).map((t) => [t.id, t.name]))

  const relays = (eventRows ?? [])
    .sort(compareEvents)
    .map((e) => ({
      id: e.id,
      label: `${e.event_definitions.name}, ${eventFor(e.sex, e.age_groups?.name ?? null)}`,
      teams: e.entries
        .flatMap((t) => (t.team_name ? [{ ...t, name: t.team_name, runners: [...t.relay_members].sort((x, y) => x.leg - y.leg) }] : []))
        .map((t) => {
          // A team runs for a meet team when all four legs are in it, as the standings count it.
          const legTeams = new Set(t.runners.filter((m) => m.leg <= 4).map((m) => teamOf.get(m.athlete_id) ?? null))
          const only = legTeams.size === 1 ? [...legTeams][0] : null
          return { ...t, meetTeam: only && t.runners.filter((m) => m.leg <= 4).length === 4 ? teamName.get(only) : undefined }
        })
        .sort((x, y) => Number(x.status === 'scratched') - Number(y.status === 'scratched') || x.name.localeCompare(y.name)),
    }))
  const total = relays.reduce((n, r) => n + r.teams.filter((t) => t.status === 'entered').length, 0)

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="relays" staff={isStaff} manage={canManage} />

      {(waiting ?? 0) > 0 && (
        <p className="mt-8 max-w-[65ch] rounded-md border border-sprint/40 bg-ice/40 px-4 py-3 text-[15px] text-night">
          <span className="font-semibold">
            {waiting} team {waiting === 1 ? 'request is' : 'requests are'} waiting.
          </span>{' '}
          Coaches asked to enter {waiting === 1 ? 'it' : 'them'}; accept or decline on the{' '}
          <Link href={`/competitions/${c.id}/entries?view=requests`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Entries tab
          </Link>
          .
        </p>
      )}

      {relays.length === 0 ? (
        <p className="mt-8 max-w-[60ch] text-[17px] text-muted-foreground">
          This meet has no relays yet. Add a relay, such as the 4 × 100m, on the{' '}
          <Link href={`/competitions/${c.id}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Events tab
          </Link>
          .
        </p>
      ) : (
        <>
          <p className="mt-8 text-[15px] text-muted-foreground">
            <span className="font-display text-[17px] font-semibold tabular-nums text-night">{total}</span> {total === 1 ? 'team' : 'teams'} entered
            across {relays.length} {relays.length === 1 ? 'relay' : 'relays'}.
          </p>
          {relays.map((r) => (
            <section key={r.id} aria-labelledby={`relay-${r.id}`} className="mt-8">
              <h2 id={`relay-${r.id}`} className="flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">
                <span><GenderText>{r.label}</GenderText></span>
                <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">
                  {r.teams.filter((t) => t.status === 'entered').length}
                </span>
              </h2>
              {r.teams.length === 0 ? (
                <p className="mt-3 text-[15px] text-muted-foreground">
                  No teams yet.{' '}
                  <Link href={`/competitions/${c.id}/entries?event=${r.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                    Enter a team
                  </Link>
                </p>
              ) : (
                <ul className="mt-4 grid gap-4 md:grid-cols-2">
                  {r.teams.map((t) => (
                    <li key={t.id} className={cn('rounded-md border border-border p-4', t.status === 'scratched' && 'opacity-60')}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <h3 className="text-[17px] font-bold text-night">{t.name}</h3>
                        {t.status === 'scratched' ? (
                          <span className="rounded bg-destructive/5 px-2 py-0.5 text-sm font-semibold text-destructive">Scratched</span>
                        ) : (
                          t.meetTeam && <span className="rounded bg-ice px-2 py-0.5 text-sm font-semibold text-sprint-deep">{t.meetTeam}</span>
                        )}
                      </div>
                      {t.runners.length === 0 ? (
                        <p className="mt-2 text-[15px] text-muted-foreground">No runners named yet.</p>
                      ) : (
                        <ol className="mt-3 grid gap-1.5">
                          {t.runners.map((m) => (
                            <li key={m.leg} className="grid grid-cols-[4.5rem_3.25rem_minmax(0,1fr)] items-center gap-2 text-[15px]">
                              <span className={cn('font-semibold', m.leg > 4 ? 'text-muted-foreground' : 'text-night')}>{RELAY_LEGS[m.leg - 1]}</span>
                              <span className="font-display tabular-nums text-muted-foreground">{bibOf.get(m.athlete_id) ?? '—'}</span>
                              <span className="flex min-w-0 items-center gap-2 text-night">
                                <Avatar
                                  src={photos.get(m.athlete_id)}
                                  name={m.athletes ? listName(m.athletes.first_name, m.athletes.last_name) : ''}
                                  className="size-8 text-[13px]"
                                />
                                <Flag code={m.athletes?.country_code ?? null} />
                                <span className={cn('truncate', nameColor(m.athletes?.sex))}>{m.athletes ? listName(m.athletes.first_name, m.athletes.last_name) : 'Removed athlete'}</span>
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                      <Link
                        href={`/competitions/${c.id}/entries?event=${r.id}`}
                        className="mt-3 inline-block text-[14px] font-medium text-sprint-deep underline-offset-4 hover:underline"
                      >
                        Change on the Entries tab
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </>
      )}
    </main>
  )
}
