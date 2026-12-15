import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PageHeading } from '@/components/site/page-heading'
import { requireViewer } from '@/lib/auth/session'
import { loadConsole } from '@/lib/console'

export const metadata: Metadata = { title: 'Create a competition — EdgeTime' }

/** Competitions belong to an organization: with one to choose from, go straight to the form; otherwise pick one. */
export default async function NewCompetitionPickerPage() {
  const { supabase, isPlatformAdmin } = await requireViewer('/competitions/new')
  const { organizations, isOrganizer } = await loadConsole()
  if (!isOrganizer) redirect('/competitions')
  let choices = organizations.filter((o) => o.isAdmin).map((o) => ({ id: o.id, name: o.name }))
  if (isPlatformAdmin) {
    const { data } = await supabase.from('organizations').select('id, name').order('name').limit(200)
    choices = data ?? choices
  }
  if (choices.length === 1) redirect(`/organizations/${choices[0]!.id}/competitions/new`)

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <PageHeading title="Create a competition" />
      {choices.length === 0 ? (
        <p className="mt-6 max-w-[60ch] text-muted-foreground">
          Competitions are created by an admin of an organization.{' '}
          <Link href="/organizations/new" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
            Register your organization
          </Link>
          , or ask its admin to create the competition and make you its manager.
        </p>
      ) : (
        <>
          <p className="mt-4 text-muted-foreground">Which organization runs it?</p>
          <ul className="mt-6 divide-y divide-border border-y border-border">
            {choices.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/organizations/${o.id}/competitions/new`}
                  className="block py-3.5 font-semibold text-night transition-colors hover:bg-ice/60 hover:text-sprint-deep sm:px-3"
                >
                  {o.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
