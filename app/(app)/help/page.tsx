import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { HelpLessons } from '@/components/competitions/beginner-guide'
import { PageHeading } from '@/components/site/page-heading'
import { SupportLink } from '@/components/site/support-link'
import { requireViewer } from '@/lib/auth/session'
import { loadConsole } from '@/lib/console'
import { REMEMBERED_COMPETITION } from '@/lib/hosts'

export const metadata: Metadata = { title: 'Help — EdgeTime' }

/** The beginner guide's lessons to read or replay at any time, opened in the meet last worked on. */
export default async function HelpPage() {
  await requireViewer('/help')
  const [{ competitions }, jar] = await Promise.all([loadConsole(), cookies()])
  const managed = competitions.filter((c) => c.canManage)
  const meet = managed.find((c) => c.id === jar.get(REMEMBERED_COMPETITION)?.value) ?? managed[0]

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
      <PageHeading title="Help">How to run a meet, step by step. Pick what you need help with.</PageHeading>
      <HelpLessons meet={meet ? { id: meet.id, name: meet.name } : null} />
      <section aria-labelledby="stuck" className="mt-12">
        <h2 id="stuck" className="text-[22px] font-bold italic text-night">
          Still stuck?
        </h2>
        <p className="mt-1.5 text-[16px] text-night">
          <SupportLink subject="Help with EdgeTime" /> and tell us what you were trying to do.
        </p>
      </section>
    </main>
  )
}
