import type { Metadata } from 'next'
import { PageHeading } from '@/components/site/page-heading'
import { requireViewer } from '@/lib/auth/session'
import { countryOptions } from '@/lib/orgs'
import { RegisterForm } from './register-form'

export const metadata: Metadata = { title: 'Register an organization — EdgeTime' }

export default async function NewOrganizationPage() {
  await requireViewer('/organizations/new')

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
        <PageHeading title="Register an organization">
          Clubs, schools, councils and federations register once, then confirm their athletes and host meets.
        </PageHeading>
        <div className="mt-10">
          <RegisterForm countries={countryOptions()} />
        </div>
    </main>
  )
}
