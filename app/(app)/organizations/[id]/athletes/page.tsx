import type { Metadata } from 'next'
import Link from 'next/link'
import { AthleteForm, ClubForm } from '@/components/athletes/athlete-forms'
import { CsvImportForm } from '@/components/athletes/csv-import-form'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { Flag } from '@/components/ui/flag'
import { FormMessage } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Avatar } from '@/components/ui/avatar'
import { GenderText } from '@/components/ui/gender-text'
import { athletePhotos } from '@/lib/photos'
import { ATHLETE_SEX_LABEL, listName, nameColor } from '@/lib/athletes'
import { clubKey, clubNames } from '@/lib/clubs'
import { countryName, countryOptions } from '@/lib/orgs'
import { loadRegistry } from '@/lib/registry-access'
import { cn } from '@/lib/utils'
import { importAthletes, removeClub } from './actions'

export const metadata: Metadata = { title: 'Athletes and clubs — EdgeTime' }

const LIMIT = 300

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  'athlete-saved': { tone: 'success', text: 'Athlete saved.' },
  'athlete-deleted': { tone: 'success', text: 'Athlete deleted.' },
  'club-removed': { tone: 'success', text: 'Club removed.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission.' },
}

/** "12 Mar 2009" from "2009-03-12", without time-zone shifts. */
function formatBirth(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y!, m! - 1, d!)),
  )
}

export default async function AthletesPage({ params, searchParams }: PageProps<'/organizations/[id]/athletes'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, org, isPlatformAdmin } = await loadRegistry(id, `/organizations/${id}/athletes`)
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 60) : ''
  const clubFilter = typeof query.club === 'string' && /^[0-9a-f-]{36}$/i.test(query.club) ? query.club : ''

  let athleteQuery = supabase
    .from('athletes')
    .select('id, first_name, last_name, sex, date_of_birth, club_id, country_code', { count: 'exact' })
    .eq('organization_id', org.id)
    .order('last_name')
    .order('first_name')
    .limit(LIMIT)
  if (q) {
    // Commas and brackets would break the or() filter; names never need them.
    const term = q.replace(/[,()%*\\]/g, ' ').trim()
    if (term) athleteQuery = athleteQuery.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`)
  }
  if (clubFilter) athleteQuery = athleteQuery.eq('club_id', clubFilter)

  const [{ data: athletes, count }, { data: clubs }, { count: total }, photos, directory] = await Promise.all([
    athleteQuery,
    supabase.from('clubs').select('id, name, short_name, city, country_code, athletes(count)').eq('organization_id', org.id).order('name'),
    supabase.from('athletes').select('id', { count: 'exact', head: true }).eq('organization_id', org.id),
    athletePhotos(supabase, org.id),
    clubNames(supabase),
  ])
  const openClub = clubs?.find((c) => c.id === clubFilter)

  const clubName = new Map((clubs ?? []).map((c) => [c.id, c.short_name ?? c.name]))
  const clubOptions = (clubs ?? []).map((c) => ({ value: c.id, label: c.short_name ? `${c.name} (${c.short_name})` : c.name }))
  const countries = countryOptions().map((c) => ({ value: c.code, label: c.name }))
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined
  const filtered = Boolean(q || clubFilter)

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
        </div>
      )}
      <PageHeading title="Athletes and clubs">
        Everyone {org.name} can enter in its competitions. Only the people who run its competitions can see this list. You can open an athlete to read their details; only EdgeTime support can change them.
      </PageHeading>

      <div className="mt-8">
        <CsvImportForm action={importAthletes} hidden={{ organization_id: org.id }} emptyCountry={null} title="Add a whole squad at once" />
      </div>

      <section aria-labelledby="athletes" className="mt-10">
        <h2 id="athletes" className="scroll-mt-20 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          {openClub ? `Athletes of ${openClub.name}` : 'Athletes'}
          <span className="ml-2 font-display text-[18px] font-semibold not-italic tabular-nums text-muted-foreground">{(openClub ? count : total) ?? 0}</span>
        </h2>

        {(total ?? 0) > 0 && (
          <form key={`${q}|${clubFilter}`} role="search" className="mt-5 flex flex-wrap items-end gap-3" action={`/organizations/${org.id}/athletes`}>
            <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
              <label htmlFor="q" className="text-[15px] font-semibold text-night">
                Find by name
              </label>
              <Input id="q" name="q" type="search" defaultValue={q} autoComplete="off" />
            </div>
            {(clubs ?? []).length > 0 && (
              <div className="grid basis-48 gap-1.5">
                <label htmlFor="club" className="text-[15px] font-semibold text-night">
                  Club
                </label>
                <Select id="club" name="club" defaultValue={clubFilter}>
                  <option value="">All clubs</option>
                  {(clubs ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <Button type="submit" variant="outline">
              Show
            </Button>
            {filtered && (
              <Link href={`/organizations/${org.id}/athletes`} className="pb-2.5 text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
                Show everyone
              </Link>
            )}
          </form>
        )}

        {athletes && athletes.length > 0 ? (
          <>
            <ul className="mt-5 divide-y divide-border border-y border-border">
              {athletes.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/organizations/${org.id}/athletes/${a.id}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-0.5 px-1 py-3 transition-colors hover:bg-ice/50 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_minmax(0,10rem)]"
                  >
                    <span className="flex min-w-0 items-center gap-2 font-semibold text-night">
                      <Avatar src={photos.get(a.id)} name={listName(a.first_name, a.last_name)} className="size-8 text-[13px]" />
                      <Flag code={a.country_code} />
                      <span className={cn('truncate', nameColor(a.sex))}>{listName(a.first_name, a.last_name)}</span>
                    </span>
                    <span className="text-[15px] text-muted-foreground sm:text-night"><GenderText>{ATHLETE_SEX_LABEL[a.sex]}</GenderText></span>
                    <span className="text-[15px] tabular-nums text-muted-foreground">
                      {a.date_of_birth ? formatBirth(a.date_of_birth) : 'No birth date'}
                    </span>
                    <span className="truncate text-[15px] text-muted-foreground">{a.club_id ? clubName.get(a.club_id) : '—'}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {(count ?? 0) > LIMIT && (
              <p className="mt-3 text-[15px] text-muted-foreground">
                Showing the first {LIMIT} of {count}. Search by name to find someone.
              </p>
            )}
          </>
        ) : (
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            {filtered ? 'Nobody matches. Try part of the name.' : 'No athletes yet. Add them below, one by one.'}
          </p>
        )}
      </section>

      <section aria-labelledby="add-athlete" className="mt-14">
        <h2 id="add-athlete" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Add an athlete
        </h2>
        <p className="mt-4 max-w-[60ch] text-[15px] text-muted-foreground">Check the details before you add them. Afterwards only EdgeTime support can change them.</p>
        <div className="mt-6 max-w-2xl">
          <AthleteForm
            organizationId={org.id}
            initial={{ firstName: '', lastName: '', sex: '', dateOfBirth: '', countryCode: org.country_code, clubId: '' }}
            countries={countries}
            clubs={clubOptions}
          />
        </div>
      </section>

      <section aria-labelledby="clubs" className="mt-14">
        <h2 id="clubs" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Clubs and schools
        </h2>
        {clubs && clubs.length > 0 ? (
          <ul className="divide-y divide-border border-b border-border">
            {clubs.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
                <span className="min-w-0">
                  <Link href={`/organizations/${org.id}/athletes?club=${c.id}#athletes`} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                    {c.name}
                  </Link>
                  {c.short_name && <span className="ml-2 font-display text-[15px] font-semibold text-muted-foreground">{c.short_name}</span>}
                  <span className="ml-3 text-[15px] tabular-nums text-muted-foreground">
                    {c.athletes[0]?.count ?? 0} {c.athletes[0]?.count === 1 ? 'athlete' : 'athletes'}
                  </span>
                  {c.city && <span className="block text-[15px] text-muted-foreground">{[c.city, c.country_code && countryName(c.country_code)].filter(Boolean).join(', ')}</span>}
                </span>
                {/* Removing a club takes it off its athletes, so organizers can only remove an empty one. */}
                {(isPlatformAdmin || !c.athletes[0]?.count) && (
                  <ConfirmAction
                    action={removeClub}
                    fields={{ id: c.id, organization_id: org.id }}
                    label="Remove"
                    question="Remove? Athletes stay."
                    confirmLabel="Yes, remove"
                    pendingLabel="Removing…"
                    summary={`club ${c.name}`}
                  />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            No clubs yet. A club comes on this list with the first athlete you accept from it, or add one here.
          </p>
        )}
        <div className="mt-6">
          <ClubForm organizationId={org.id} clubs={directory.filter((n) => !clubs?.some((c) => clubKey(c.name) === clubKey(n)))} />
        </div>
      </section>
    </main>
  )
}
