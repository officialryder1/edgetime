import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '@/components/site/page-heading'
import { requireViewer } from '@/lib/auth/session'
import { countryOptions } from '@/lib/orgs'
import { ManagedAthleteForm } from '../managed-athlete-form'

export const metadata: Metadata = { title: 'Edit athlete — EdgeTime' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function EditManagedAthletePage({ params }: PageProps<'/my-athletes/[athleteId]'>) {
  const { athleteId } = await params
  if (!UUID.test(athleteId)) notFound()
  const { supabase, user } = await requireViewer(`/my-athletes/${athleteId}`)
  const { data: a } = await supabase
    .from('managed_athletes')
    .select('id, first_name, last_name, sex, date_of_birth, club, country_code')
    .eq('id', athleteId)
    .eq('manager_id', user.id)
    .maybeSingle()
  if (!a) notFound()
  const [y = '', m = '', d = ''] = a.date_of_birth.split('-')

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href="/my-athletes" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          My athletes
        </Link>
      </p>
      <PageHeading title={`${a.first_name} ${a.last_name}`}>
        Name, date of birth and category are locked once the athlete has been entered in a competition.
      </PageHeading>
      <div className="mt-8">
        <ManagedAthleteForm
          id={a.id}
          countries={countryOptions()}
          values={{
            first_name: a.first_name,
            last_name: a.last_name,
            dob_day: String(Number(d)),
            dob_month: String(Number(m)),
            dob_year: y,
            sex: a.sex,
            club: a.club ?? '',
            country: a.country_code,
          }}
        />
      </div>
    </main>
  )
}
