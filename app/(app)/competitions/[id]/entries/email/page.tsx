import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { EmailForm } from '@/components/competitions/email-form'
import { PageHeading } from '@/components/site/page-heading'
import { loadCompetition } from '@/lib/competition-access'
import { AUDIENCES, isAudience, sentText } from '@/lib/meet-email'
import { postedAt } from '@/lib/news'

export const metadata: Metadata = { title: 'Email athletes — EdgeTime' }

const LINK = 'font-medium text-sprint-deep underline-offset-4 hover:underline'

/** One message by email to the athletes and coaches who registered on the public site, and the ones sent before. */
export default async function EmailAthletesPage({ params }: PageProps<'/competitions/[id]/entries/email'>) {
  const { id } = await params
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/entries/email`)
  if (!canManage) notFound()

  const [{ data: found }, { data: messages }] = await Promise.all([
    supabase.rpc('competition_email_counts', { p_competition: c.id }).throwOnError(),
    supabase.from('competition_emails').select('id, audience, subject, body, recipients, sent, created_at').eq('competition_id', c.id).order('created_at', { ascending: false }).throwOnError(),
  ])
  const counts = { all: found?.[0]?.everyone ?? 0, accepted: found?.[0]?.accepted ?? 0 }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className={LINK}>
          {org.name}
        </Link>
      </p>
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="entries" staff={isStaff} manage={canManage} />
      <p className="mt-6">
        <Link href={`/competitions/${c.id}/entries?view=requests`} className={`inline-flex min-h-11 items-center ${LINK}`}>
          Back to requests
        </Link>
      </p>

      <section aria-labelledby="write" className="mt-2">
        <h2 id="write" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Email the athletes
        </h2>
        <p className="mt-3 max-w-[62ch] text-muted-foreground">
          For news about this meet, such as a report time or a change of venue. It goes to those who registered on EdgeTime. When a
          coach registered the athlete, the coach gets it. Athletes you added yourself have no email here.
        </p>
        <p className="mt-2 max-w-[62ch] text-muted-foreground">
          {c.contact_email ? (
            <>Replies go to {c.contact_email}.</>
          ) : (
            <>
              Nobody can reply yet.{' '}
              <Link href={`/competitions/${c.id}/details`} className={LINK}>
                Add a contact email on Details
              </Link>{' '}
              to get replies.
            </>
          )}
        </p>
        <div className="mt-6">
          {counts.all === 0 ? (
            <p className="rounded-md bg-ice px-4 py-3">Nobody has registered on EdgeTime for this meet yet, so there is nobody to email.</p>
          ) : (
            <EmailForm competitionId={c.id} counts={counts} />
          )}
        </div>
      </section>

      {messages.length > 0 && (
        <section aria-labelledby="sent" className="mt-12">
          <h2 id="sent" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Messages
          </h2>
          <ol className="divide-y divide-border">
            {messages.map((m) => (
              <li key={m.id} className="py-4">
                <h3 className="break-words text-[18px] font-bold text-night">{m.subject}</h3>
                <p className={`mt-0.5 text-[15px] ${m.sent === m.recipients ? 'text-muted-foreground' : 'font-semibold text-destructive'}`}>
                  {sentText(m.sent, m.recipients)}, {postedAt(m.created_at, c.timezone)}
                  {isAudience(m.audience) && ` (${AUDIENCES[m.audience].toLowerCase()})`}
                </p>
                <p className="mt-2 max-w-[68ch] whitespace-pre-line break-words text-[16px] leading-relaxed text-night">{m.body}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  )
}
