import type { Metadata } from 'next'
import { PageHeading } from '@/components/site/page-heading'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { countryOptions } from '@/lib/orgs'
import { RegisterForm } from './register-form'

export const metadata: Metadata = { title: 'Create an organization — EdgeTime' }

/** Platform admins only; the database refuses everyone else too. */
export default async function NewOrganizationPage() {
  await requirePlatformAdmin('/organizations/new')

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
        <PageHeading title="Create an organization">
          For someone who has arranged with EdgeTime to host meets. Only EdgeTime admins can do this.
        </PageHeading>
        <div className="mt-10">
          <RegisterForm countries={countryOptions()} />
        </div>
    </main>
  )
}
