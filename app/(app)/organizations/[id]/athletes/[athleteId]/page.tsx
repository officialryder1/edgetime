import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { DetailsList } from '@/components/athlete/details-list'
import { AthleteForm } from '@/components/athletes/athlete-forms'
import { PageHeading } from '@/components/site/page-heading'
import { SupportLink } from '@/components/site/support-link'
import { Avatar } from '@/components/ui/avatar'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { toValues } from '@/lib/athlete-profile'
import { athletePhotos } from '@/lib/photos'
import { countryOptions } from '@/lib/orgs'
import { loadRegistry } from '@/lib/registry-access'
import { deleteAthlete } from '../actions'
import { UUID } from '@/lib/auth/validation'
import { listName, nameColor } from '@/lib/athletes'

export const metadata: Metadata = { title: 'Athlete — EdgeTime' }

export default async function AthletePage({ params, searchParams }: PageProps<'/organizations/[id]/athletes/[athleteId]'>) {
  const [{ id, athleteId }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(athleteId)) notFound()
  const { supabase, org, isPlatformAdmin } = await loadRegistry(id, `/organizations/${id}/athletes/${athleteId}`)

  const [{ data: athlete }, { data: clubs }, { data: entries }, photos] = await Promise.all([
    supabase
      .from('athletes')
      .select('id, first_name, last_name, sex, date_of_birth, country_code, club_id, organization_id')
      .eq('id', athleteId)
      .eq('organization_id', org.id)
      .maybeSingle(),
    supabase.from('clubs').select('id, name, short_name').eq('organization_id', org.id).order('name'),
    supabase
      .from('entries')
      .select('id, competitions(id, name), competition_events(event_definitions(name))')
      .eq('athlete_id', athleteId),
    athletePhotos(supabase, org.id),
  ])
  if (!athlete) notFound()

  // Group entries by competition so the athlete's programme reads at a glance.
  const byCompetition = new Map<string, { name: string; events: string[] }>()
  for (const e of entries ?? []) {
    if (!e.competitions) continue
    const item = byCompetition.get(e.competitions.id) ?? { name: e.competitions.name, events: [] }
    if (e.competition_events?.event_definitions) item.events.push(e.competition_events.event_definitions.name)
    byCompetition.set(e.competitions.id, item)
  }
  const name = listName(athlete.first_name, athlete.last_name)
  const club = clubs?.find((c) => c.id === athlete.club_id)?.name ?? null
  const hasEntries = (entries ?? []).length > 0

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}/athletes`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          Athletes and clubs
        </Link>
      </p>
      {query.notice === 'has-entries' && (
        <div className="mb-8">
          <FormMessage tone="error">This athlete has entries. Remove the entries first, then delete the athlete.</FormMessage>
        </div>
      )}
      <div className="flex items-center gap-4">
        <Avatar src={photos.get(athlete.id)} name={name} className="size-16 shrink-0 text-[22px]" />
        <PageHeading
          title={
            <span className="flex items-center gap-3">
              <Flag code={athlete.country_code} className="shrink-0" />
              <span className={nameColor(athlete.sex)}>{name}</span>
            </span>
          }
        />
      </div>

      <div className="mt-8">
        {isPlatformAdmin ? (
          <AthleteForm
            organizationId={org.id}
            athleteId={athlete.id}
            initial={{
              firstName: athlete.first_name,
              lastName: athlete.last_name,
              sex: athlete.sex,
              dateOfBirth: athlete.date_of_birth ?? '',
              countryCode: athlete.country_code ?? '',
              clubId: athlete.club_id ?? '',
            }}
            countries={countryOptions().map((c) => ({ value: c.code, label: c.name }))}
            clubs={(clubs ?? []).map((c) => ({ value: c.id, label: c.short_name ? `${c.name} (${c.short_name})` : c.name }))}
          />
        ) : (
          <>
            <DetailsList values={toValues({ ...athlete, club })} />
            <p className="mt-4 max-w-[60ch] text-[15px] text-muted-foreground">
              You can read these details but not change them. Something wrong? <SupportLink subject="Correct an athlete’s details" />.
            </p>
          </>
        )}
      </div>

      <section aria-labelledby="entered" className="mt-14">
        <h2 id="entered" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Entered in
        </h2>
        {hasEntries ? (
          <ul className="divide-y divide-border border-b border-border">
            {[...byCompetition].map(([cid, c]) => (
              <li key={cid} className="py-3">
                <Link href={`/competitions/${cid}/entries`} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                  {c.name}
                </Link>
                <span className="block text-[15px] text-muted-foreground">{c.events.join(', ')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-muted-foreground">No entries yet.</p>
        )}
      </section>

      {isPlatformAdmin && (
        <section aria-labelledby="delete" className="mt-14">
          <h2 id="delete" className="border-b-2 border-border pb-2 text-[18px] font-bold italic text-night">
            Delete this athlete
          </h2>
          <p className="mt-3 max-w-[60ch] text-[15px] text-muted-foreground">
            {hasEntries
              ? 'Their entries must be removed first, from each competition’s Entries page.'
              : 'Removes the athlete and their bib numbers from this organization’s records.'}
          </p>
          {!hasEntries && (
            <div className="mt-4">
              <ConfirmAction
                action={deleteAthlete}
                fields={{ id: athlete.id, organization_id: org.id }}
                label="Delete athlete"
                question="Delete for good?"
                confirmLabel="Yes, delete"
                pendingLabel="Deleting…"
                summary={name}
              />
            </div>
          )}
        </section>
      )}
    </main>
  )
}
