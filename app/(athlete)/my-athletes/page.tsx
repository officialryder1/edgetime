import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { SupportLink } from '@/components/site/support-link'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { requireViewer } from '@/lib/auth/session'
import { safeNextPath } from '@/lib/auth/validation'
import { clubNames } from '@/lib/clubs'
import { consoleUrl } from '@/lib/hosts'
import { countryOptions } from '@/lib/orgs'
import { ClubStatus } from '@/components/athlete/club-status'
import { CsvImportForm } from '@/components/athletes/csv-import-form'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { listName, nameColor } from '@/lib/athletes'
import { importManagedAthletes, removeManagedAthlete } from './actions'
import { ManagedAthleteForm } from './managed-athlete-form'

export const metadata: Metadata = { title: 'My athletes — EdgeTime' }

const EMPTY = { first_name: '', last_name: '', dob_day: '', dob_month: '', dob_year: '', sex: '', club: '', country: 'NG' }

/** Coaches, parents and schools keep the athletes they enter here, once, and enter them into any competition. */
export default async function MyAthletesPage({ searchParams }: PageProps<'/my-athletes'>) {
  const [{ supabase, user }, query] = await Promise.all([requireViewer('/my-athletes'), searchParams])
  const [{ data }, clubs, { data: standings }, { count: runs }] = await Promise.all([
    supabase
      .from('managed_athletes')
      .select('id, first_name, last_name, sex, date_of_birth, club, country_code')
      .eq('manager_id', user.id)
      .order('last_name')
      .order('first_name'),
    clubNames(supabase),
    supabase.rpc('my_clubs'),
    supabase.from('role_assignments').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('role', 'org_admin'),
  ])
  const standing = new Map((standings ?? []).map((s) => [s.managed_athlete_id, s]))
  const athletes = data ?? []
  const next = safeNextPath(query.next)
  const backToRegistration = next.startsWith('/register/') ? next : ''

  const notice = query.added
    ? 'Athlete added.'
    : query.removed
      ? 'Athlete removed.'
      : null

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {(notice || query.error) && (
        <div className="mb-8">
          {query.error ? (
            <FormMessage tone="error">This athlete has been entered in a competition, so they stay on your list.</FormMessage>
          ) : (
            <FormMessage tone="success">
              {notice}
              {backToRegistration && (
                <>
                  {' '}
                  <Link href={backToRegistration} className="font-semibold underline underline-offset-4">
                    Back to registration
                  </Link>
                </>
              )}
            </FormMessage>
          )}
        </div>
      )}
      <PageHeading title="My athletes">
        Coaches, parents and schools: add each athlete once, then enter them into any competition from its Register button. Check each one before you save: their details lock, and only support can change them.
      </PageHeading>
      {runs === 0 && (
        <p className="mt-4 max-w-[60ch]">
          Run a club or school?{' '}
          <Link href={`${consoleUrl()?.origin ?? ''}/organizations/new`} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
            Register it to confirm your athletes
          </Link>
          . You don’t need to run meets.
        </p>
      )}

      <div className="mt-8">
        <CsvImportForm action={importManagedAthletes} emptyCountry="NG" title="Add your whole team at once" />
      </div>

      <section aria-labelledby="list" className="mt-10">
        <h2 id="list" className="flex items-baseline justify-between border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          On your list
          <span className="text-[15px] font-semibold not-italic text-muted-foreground tabular-nums">{athletes.length}</span>
        </h2>
        {athletes.length === 0 ? (
          <p className="mt-4 max-w-[60ch] text-[17px] text-muted-foreground">No athletes yet. Add the first one below.</p>
        ) : (
          <ul className="divide-y divide-border border-b border-border">
            {athletes.map((a) => (
              <li key={a.id} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-semibold text-night">
                    <Avatar name={listName(a.first_name, a.last_name)} className="size-8 text-[13px]" />
                    <Flag code={a.country_code} />
                    <span className={nameColor(a.sex)}>
                      {listName(a.first_name, a.last_name)}
                    </span>
                  </span>
                  <span className="block text-[15px] text-muted-foreground">
                    <GenderText>{a.sex === 'female' ? 'Women' : 'Men'}</GenderText>, born {a.date_of_birth.slice(0, 4)}
                    {a.club && `, ${a.club}`}
                  </span>
                  {standing.has(a.id) && <ClubStatus standing={standing.get(a.id)!} id={a.id} name={listName(a.first_name, a.last_name)} />}
                </span>
                <span className="flex items-center gap-1">
                  <ConfirmAction
                    action={removeManagedAthlete}
                    fields={{ id: a.id }}
                    label="Remove"
                    question="Remove from your list?"
                    confirmLabel="Remove"
                    pendingLabel="Removing…"
                    summary={listName(a.first_name, a.last_name)}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
        {athletes.length > 0 && (
          <p className="mt-4 text-[15px] text-muted-foreground">
            Something wrong? <SupportLink subject="Correct an athlete’s details" />.
          </p>
        )}
      </section>

      <section aria-labelledby="add" className="mt-12">
        <h2 id="add" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Add an athlete
        </h2>
        <div className="mt-6">
          <ManagedAthleteForm values={EMPTY} countries={countryOptions()} clubs={clubs} next={backToRegistration || undefined} />
        </div>
      </section>
    </main>
  )
}
