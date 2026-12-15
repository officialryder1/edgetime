import type { Metadata } from 'next'
import { AuthHeading } from '@/components/site/auth-heading'
import { safeNextPath } from '@/lib/auth/validation'
import { requireViewer } from '@/lib/auth/session'
import { countryOptions } from '@/lib/orgs'
import { TERMS_VERSION } from '@/lib/terms'
import { OnboardingForm } from './onboarding-form'

export const metadata: Metadata = { title: 'About you — EdgeTime' }

/** First visit of an athlete or coach (or terms that changed): their details, then the terms to accept. */
export default async function OnboardingPage({ searchParams }: PageProps<'/onboarding'>) {
  const [{ supabase, user }, params] = await Promise.all([requireViewer('/onboarding'), searchParams])
  const [{ data: athlete }, { data: profile }] = await Promise.all([
    supabase.from('athlete_profiles').select('first_name, last_name, date_of_birth, sex, club, country_code, terms_version').eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ])
  const [first = '', ...rest] = (profile?.full_name ?? '').split(' ')
  const [y = '', m = '', d = ''] = athlete?.date_of_birth?.split('-') ?? []
  const values = {
    first_name: athlete?.first_name ?? first,
    last_name: athlete?.last_name ?? rest.join(' '),
    dob_day: d ? String(Number(d)) : '',
    dob_month: m ? String(Number(m)) : '',
    dob_year: y,
    sex: athlete?.sex ?? '',
    club: athlete?.club ?? '',
    country: athlete?.country_code ?? 'NG',
  }
  const termsChanged = athlete !== null && athlete.terms_version !== TERMS_VERSION

  return (
    <>
      <AuthHeading title={termsChanged ? 'Our terms have changed' : 'About you'}>
        {termsChanged
          ? 'Check your details, then read and accept the new terms.'
          : 'Organizers use these details to place you in the right events and age groups.'}
      </AuthHeading>
      <OnboardingForm values={values} next={safeNextPath(params.next)} countries={countryOptions()} />
    </>
  )
}
