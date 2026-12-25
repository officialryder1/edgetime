import type { Metadata } from 'next'
import { AuthHeading } from '@/components/site/auth-heading'
import { toValues } from '@/lib/athlete-profile'
import { safeNextPath } from '@/lib/auth/validation'
import { requireViewer } from '@/lib/auth/session'
import { clubNames } from '@/lib/clubs'
import { photoUrls } from '@/lib/photos'
import { countryOptions } from '@/lib/orgs'
import { TERMS_VERSION } from '@/lib/terms'
import { OnboardingForm } from './onboarding-form'

export const metadata: Metadata = { title: 'About you — EdgeTime' }

/** First visit of an athlete or coach (or terms that changed): their details, then the terms to accept. */
export default async function OnboardingPage({ searchParams }: PageProps<'/onboarding'>) {
  const [{ supabase, user }, params] = await Promise.all([requireViewer('/onboarding'), searchParams])
  const [{ data: athlete }, { data: profile }, clubs, photos] = await Promise.all([
    supabase.from('athlete_profiles').select('first_name, last_name, date_of_birth, sex, club, country_code, terms_version').eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    clubNames(supabase),
    photoUrls(supabase, [user.id]),
  ])
  const [first = '', ...rest] = (profile?.full_name ?? '').split(' ')
  const values = athlete
    ? toValues(athlete)
    : { first_name: first, last_name: rest.join(' '), dob_day: '', dob_month: '', dob_year: '', sex: '', club: '', country: 'NG' }
  const termsChanged = athlete !== null && athlete.terms_version !== TERMS_VERSION

  return (
    <>
      <AuthHeading title={termsChanged ? 'Our terms have changed' : 'About you'}>
        {termsChanged
          ? 'Read and accept the new terms to continue. Your details stay as they are.'
          : 'Organizers use these details to place you in the right events and age groups.'}
      </AuthHeading>
      <OnboardingForm values={values} next={safeNextPath(params.next)} countries={countryOptions()} clubs={clubs} saved={athlete !== null} photo={photos.get(user.id) ?? null} />
    </>
  )
}
