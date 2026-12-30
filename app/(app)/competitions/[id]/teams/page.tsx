import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { addMember, createTeam, removeMember, removeTeam, renameTeam } from '@/app/(app)/competitions/team-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { Field, FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { Select } from '@/components/ui/select'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { allRows } from '@/lib/all-rows'
import { athletePhotos } from '@/lib/photos'
import { loadBibList, type BibEntry } from '@/lib/bib-list'
import { loadCompetition } from '@/lib/competition-access'
import { SEX_LABEL, type EventSex } from '@/lib/events'
import { MEET_TEAM_NAME_MAX } from '@/lib/scoring'
import { nameColor } from '@/lib/athletes'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Teams — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'team-added': { tone: 'success', text: 'Team made. Now add its athletes below.' },
  'team-renamed': { tone: 'success', text: 'Team renamed.' },
  'team-removed': { tone: 'success', text: 'Team removed. Its athletes are in no team now.' },
  'member-added': { tone: 'success', text: 'Athlete added to the team.' },
  'member-removed': { tone: 'success', text: 'Athlete taken out of the team.' },
  'team-exists': { tone: 'error', text: 'This meet already has a team with that name. Pick another name.' },
  'bad-team': { tone: 'error', text: `Give the team a name of at most ${MEET_TEAM_NAME_MAX} characters and choose women, men or mixed.` },
  'wrong-sex': { tone: 'error', text: 'That athlete does not fit the team: women’s teams take only women, men’s teams only men.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. Only this competition’s organizers can change its teams.' },
}

const fits = (teamSex: EventSex, p: BibEntry) => teamSex === 'mixed' || (teamSex === 'women' ? p.sex === 'female' : p.sex === 'male')

/** A meet's own teams (state teams, school teams), which the standings can count instead of clubs. */
export default async function TeamsPage({ params, searchParams }: PageProps<'/competitions/[id]/teams'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/teams`)
  if (!isStaff) notFound()

  const [{ data: teams }, members, { data: setting }, people, photos] = await Promise.all([
    supabase.from('competition_teams').select('id, name, sex').eq('competition_id', c.id).order('name'),
    allRows((from, to) => supabase.from('team_members').select('team_id, athlete_id').eq('competition_id', c.id).order('athlete_id').range(from, to)),
    supabase.from('competitions').select('score_by').eq('id', c.id).maybeSingle(),
    loadBibList(supabase, c.id),
    athletePhotos(supabase, org.id),
  ])
  const teamOf = new Map(members.map((m) => [m.athlete_id, m.team_id]))
  const teamName = new Map((teams ?? []).map((t) => [t.id, t.name]))
  const byTeam = Map.groupBy(people.filter((p) => teamOf.has(p.id)), (p) => teamOf.get(p.id)!)
  const loose = people.filter((p) => !teamOf.has(p.id))
  const byTeams = setting?.score_by === 'teams'
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="teams" staff={isStaff} manage={canManage} />

      <p className="mt-8 max-w-[65ch] rounded-md border border-border bg-line px-4 py-3 text-[15px] text-night">
        {byTeams ? (
          <>
            <span className="font-semibold">The medal table counts these teams.</span> Athletes in no team win medals for nobody, and a relay
            medal goes to a team when all four runners are in it.
          </>
        ) : (
          <>
            <span className="font-semibold">The medal table counts clubs for now.</span> To count these teams instead, switch it on the{' '}
            <Link href={`/competitions/${c.id}/statistics`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
              Statistics tab
            </Link>
            .
          </>
        )}
      </p>

      {canManage && (
        <section aria-labelledby="new-team" className="mt-8 rounded-md border border-border p-5">
          <h2 id="new-team" className="mb-4 text-[18px] font-bold italic text-night">
            Make a team
          </h2>
          <form action={createTeam} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
            <input type="hidden" name="competition_id" value={c.id} />
            <Field name="name" label="Team name" required maxLength={MEET_TEAM_NAME_MAX} placeholder="Lagos State" />
            <div className="grid gap-1.5">
              <label htmlFor="team-sex" className="text-[15px] font-semibold text-night">
                Who it takes
              </label>
              <Select id="team-sex" name="sex" required defaultValue="">
                <option value="" disabled>
                  Choose
                </option>
                <option value="women" className="text-women">Women</option>
                <option value="men" className="text-men">Men</option>
                <option value="mixed">Mixed (anyone)</option>
              </Select>
            </div>
            <Button type="submit">Make team</Button>
          </form>
        </section>
      )}

      <section aria-labelledby="team-list" className="mt-10">
        <h2 id="team-list" className="flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Teams
          <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{teams?.length ?? 0}</span>
        </h2>
        {!teams?.length ? (
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            No teams yet. Use teams when athletes compete for something other than their club, such as their state or school.
          </p>
        ) : (
          <ul className="mt-2 grid gap-4">
            {teams.map((t) => {
              const list = byTeam.get(t.id) ?? []
              const candidates = people.filter((p) => teamOf.get(p.id) !== t.id && fits(t.sex, p))
              return (
                <li key={t.id} className="rounded-md border border-border p-4 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-[19px] font-bold text-night">{t.name}</h3>
                    <p className="text-[14px] text-muted-foreground">
                      <GenderText>{SEX_LABEL[t.sex]}</GenderText>, <span className="tabular-nums">{list.length}</span> {list.length === 1 ? 'athlete' : 'athletes'}
                    </p>
                  </div>
                  {list.length > 0 && (
                    <ul className="mt-3 divide-y divide-border">
                      {list.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="flex min-w-0 items-center gap-2">
                            <Avatar src={photos.get(p.id)} name={p.name} className="size-8 text-[13px]" />
                            <Flag code={p.countryCode} />
                            <span className="min-w-0">
                              <span className={cn('font-medium', nameColor(p.sex))}>{p.name}</span>
                              {p.club && <span className="text-[14px] text-muted-foreground">, {p.club}</span>}
                            </span>
                          </span>
                          {canManage && (
                            <form action={removeMember}>
                              <input type="hidden" name="competition_id" value={c.id} />
                              <input type="hidden" name="athlete_id" value={p.id} />
                              <Button type="submit" size="sm" variant="ghost" className="text-muted-foreground" aria-label={`Take ${p.name} out of ${t.name}`}>
                                Take out
                              </Button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {canManage && (
                    <>
                      {candidates.length > 0 ? (
                        <form action={addMember} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                          <input type="hidden" name="competition_id" value={c.id} />
                          <input type="hidden" name="team_id" value={t.id} />
                          <div className="grid gap-1.5">
                            <label htmlFor={`add-${t.id}`} className="text-[15px] font-semibold text-night">
                              Add an athlete
                            </label>
                            <Select id={`add-${t.id}`} name="athlete_id" required defaultValue="">
                              <option value="" disabled>
                                Choose from the meet’s athletes
                              </option>
                              {candidates.map((p) => (
                                <option key={p.id} value={p.id} className={nameColor(p.sex)}>
                                  {p.name}
                                  {p.club ? `, ${p.club}` : ''}
                                  {teamOf.has(p.id) ? ` (moves from ${teamName.get(teamOf.get(p.id)!)})` : ''}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <Button type="submit" variant="outline">
                            Add
                          </Button>
                        </form>
                      ) : (
                        <p className="mt-3 text-[14px] text-muted-foreground">
                          {people.length === 0
                            ? 'Athletes show up here once they are entered in events.'
                            : list.length === 0
                              ? `No ${t.sex === 'women' ? 'women' : 'men'} are entered in events yet. They show up here once they are.`
                              : 'Every athlete who fits this team is in it.'}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-2">
                        <details className="min-w-0 flex-1 basis-full sm:basis-auto">
                          <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">Rename</summary>
                          <form action={renameTeam} className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                            <input type="hidden" name="competition_id" value={c.id} />
                            <input type="hidden" name="team_id" value={t.id} />
                            <Field id={`name-${t.id}`} name="name" label="New name" required maxLength={MEET_TEAM_NAME_MAX} defaultValue={t.name} />
                            <Button type="submit" variant="outline">
                              Save
                            </Button>
                          </form>
                        </details>
                        <ConfirmAction
                          action={removeTeam}
                          fields={{ competition_id: c.id, team_id: t.id }}
                          label="Remove team"
                          question={`Remove ${t.name}?`}
                          confirmLabel="Yes, remove"
                          pendingLabel="Removing…"
                          summary={list.length ? `Its ${list.length} athletes stay in the meet, in no team.` : 'It has no athletes.'}
                        />
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {teams && teams.length > 0 && loose.length > 0 && (
        <section aria-labelledby="no-team" className="mt-10">
          <h2 id="no-team" className="flex items-baseline justify-between gap-4 border-b-2 border-border pb-2 text-[18px] font-bold italic">
            In no team yet
            <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{loose.length}</span>
          </h2>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
            {loose.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-1.5 text-[15px]">
                <Avatar src={photos.get(p.id)} name={p.name} className="size-8 text-[13px]" />
                <Flag code={p.countryCode} />
                <span className="min-w-0">
                  <span className={nameColor(p.sex)}>{p.name}</span>
                  {p.club && <span className="text-muted-foreground">, {p.club}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
