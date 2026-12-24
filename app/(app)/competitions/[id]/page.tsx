import { Check } from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { CompetitionStatusLabel } from '@/components/competitions/competition-status'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { bannerUrl } from '@/lib/banners'
import { loadCompetition } from '@/lib/competition-access'
import {
  formatCompetitionDay,
  formatCompetitionTime,
  LEVEL_LABEL,
  PROFILE_LABEL,
  zoneName,
} from '@/lib/competitions'
import { formatDate } from '@/lib/format'
import { countryName } from '@/lib/orgs'
import { cn } from '@/lib/utils'
import { changeCompetitionStatus, deleteCompetition } from '../actions'

export const metadata: Metadata = { title: 'Competition — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  created: { tone: 'success', text: 'Competition created as a draft.' },
  saved: { tone: 'success', text: 'Changes saved.' },
  published: { tone: 'success', text: 'Published. Anyone can now find this competition on EdgeTime.' },
  unpublished: { tone: 'success', text: 'Moved back to draft. Only your organization can see it now.' },
  cancelled: { tone: 'success', text: 'Marked as cancelled. It stays listed so people know it is not going ahead.' },
  restored: { tone: 'success', text: 'Restored as a draft.' },
  'not-verified': { tone: 'error', text: 'This organization has not been verified yet, so the competition cannot be published.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission, or the competition has changed.' },
}

export default async function CompetitionPage({ params, searchParams }: PageProps<'/competitions/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, canDelete, isStaff } = await loadCompetition(id, `/competitions/${id}`)

  const [{ data: events }, { count: entryCount }, { data: progress }] = await Promise.all([
    supabase.from('competition_events').select('id, event_rounds(id, starts_at)').eq('competition_id', c.id),
    supabase.from('entries').select('id', { count: 'exact', head: true }).eq('competition_id', c.id).eq('status', 'entered'),
    supabase.rpc('public_round_progress', { p_competition: c.id }),
  ])
  const eventCount = events?.length ?? 0
  const rounds = (events ?? []).flatMap((e) => e.event_rounds)
  const scheduled = rounds.filter((r) => r.starts_at).length
  const withLists = (progress ?? []).filter((p) => p.heats > 0).length
  const officialRounds = (progress ?? []).filter((p) => p.heats > 0 && p.official === p.heats).length
  const base = `/competitions/${c.id}`
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const steps: Step[] = [
    {
      title: 'Choose the events',
      done: eventCount > 0,
      detail: eventCount > 0 ? `${plural(eventCount, 'event', 'events')} added.` : 'Pick the races, jumps and throws, and who each is for.',
      href: `${base}/events`,
      action: 'Choose events',
      review: 'Change events',
    },
    {
      title: 'Set the schedule',
      done: rounds.length > 0 && scheduled === rounds.length,
      detail:
        rounds.length === 0
          ? 'Once there are events, give each round a day and a start time.'
          : `${scheduled} of ${plural(rounds.length, 'round has', 'rounds have')} a start time.`,
      href: `${base}/schedule`,
      action: 'Set the schedule',
      review: 'See the schedule',
    },
    {
      title: 'Publish the meet',
      done: c.status !== 'draft',
      detail:
        c.status !== 'draft'
          ? 'Anyone can find it on EdgeTime and athletes can sign up.'
          : org.verified_at
            ? 'Right now only your organization can see it. Publish it so athletes can find it and sign up.'
            : `Publishing opens once EdgeTime has checked ${org.name}.`,
      href: null,
      action: '',
      review: '',
      button: c.status === 'draft' && org.verified_at ? <StatusButton id={c.id} change="publish" label="Publish" primary /> : undefined,
    },
    {
      title: 'Take entries',
      done: (entryCount ?? 0) > 0,
      detail:
        (entryCount ?? 0) > 0
          ? `${plural(entryCount ?? 0, 'entry', 'entries')} so far. Each athlete in each event counts once.`
          : 'Athletes sign up on the public page, or you add them yourself.',
      href: `${base}/entries`,
      action: 'Open entries',
      review: 'See entries',
    },
    {
      title: 'Make the start lists',
      done: rounds.length > 0 && withLists === rounds.length,
      detail:
        withLists > 0
          ? `Start lists made for ${withLists} of ${plural(rounds.length, 'round', 'rounds')}.`
          : 'Put athletes into heats and lanes. EdgeTime does it for you from the entries.',
      href: `${base}/start-lists`,
      action: 'Make start lists',
      review: 'See start lists',
    },
    {
      title: 'Post the results',
      done: rounds.length > 0 && officialRounds === rounds.length,
      detail:
        officialRounds > 0
          ? `${officialRounds} of ${plural(rounds.length, 'round is', 'rounds are')} official.`
          : 'Enter times and marks as each race finishes. Fans see them live.',
      href: `${base}/results`,
      action: 'Enter results',
      review: 'See results',
    },
  ]
  const nextStep = steps.findIndex((s) => !s.done)

  const tz = c.timezone
  const sameDay = formatCompetitionDay(c.starts_at, tz) === formatCompetitionDay(c.ends_at, tz)
  const when = sameDay
    ? `${formatCompetitionDay(c.starts_at, tz)}, ${formatCompetitionTime(c.starts_at, tz)} to ${formatCompetitionTime(c.ends_at, tz)}`
    : `${formatCompetitionDay(c.starts_at, tz)}, ${formatCompetitionTime(c.starts_at, tz)} to ${formatCompetitionDay(c.ends_at, tz)}, ${formatCompetitionTime(c.ends_at, tz)}`
  const where = [...new Set([c.venue_name, c.city, c.region, countryName(c.country_code)].filter(Boolean))].join(', ')
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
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

      {c.banner_path && (
        <div className="relative mb-6 aspect-[3/1] overflow-hidden rounded-xl bg-night">
          <Image src={bannerUrl(c.banner_path)} alt="" fill priority sizes="(min-width: 896px) 832px, 100vw" className="object-cover" />
        </div>
      )}
      <PageHeading
        title={c.name}
        aside={
          canManage ? (
            <Button asChild variant="outline">
              <Link href={`/competitions/${c.id}/edit`}>Edit details</Link>
            </Button>
          ) : undefined
        }
      />
      <CompetitionTabs id={c.id} current="overview" staff={isStaff} manage={canManage} />

      <div className="mt-8 grid gap-x-10 gap-y-5 border-y border-border py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="grid gap-1">
          <CompetitionStatusLabel status={c.status} className="text-[17px]" />
          <p className="max-w-[60ch] text-[15px] text-muted-foreground">
            {c.status === 'draft' &&
              (org.verified_at
                ? `Only people in ${org.name} can see it. Publish it when the details are right.`
                : `Only people in ${org.name} can see it. Publishing opens once EdgeTime has verified ${org.name}.`)}
            {c.status === 'published' && `Anyone can find it on EdgeTime. Published ${formatDate(c.published_at ?? c.updated_at)}.`}
            {c.status !== 'draft' && (
              <>
                {' '}
                <Link href={`/results/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Open the public results page
                </Link>
                , to share with athletes and fans.
              </>
            )}
            {c.status === 'draft' && (
              <>
                {' '}
                <Link href={`/results/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                  Preview the public results page
                </Link>
                .
              </>
            )}
            {c.status === 'cancelled' && 'It is not going ahead. It stays listed so athletes and coaches know.'}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {c.status === 'draft' && org.verified_at && <StatusButton id={c.id} change="publish" label="Publish" primary />}
            {c.status === 'published' && (
              <>
                <StatusButton id={c.id} change="unpublish" label="Move back to draft" />
                <ConfirmAction
                  action={changeCompetitionStatus}
                  fields={{ id: c.id, change: 'cancel' }}
                  label="Cancel competition"
                  question="Cancel it?"
                  confirmLabel="Yes, cancel"
                  pendingLabel="Cancelling…"
                  summary={c.name}
                />
              </>
            )}
            {c.status === 'cancelled' && <StatusButton id={c.id} change="restore" label="Restore as draft" />}
          </div>
        )}
      </div>

      <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
        <Fact label="When">
          {when}
          <span className="block text-[15px] font-normal text-muted-foreground">{zoneName(tz)}</span>
        </Fact>
        <Fact label="Where">{where}</Fact>
        <Fact label="Kind">{PROFILE_LABEL[c.profile]}</Fact>
        <Fact label="Level">{LEVEL_LABEL[c.level]}</Fact>
        {(c.contact_email || c.contact_phone) && (
          <Fact label="Contact">
            {c.contact_email && (
              <a href={`mailto:${c.contact_email}`} className="block text-sprint-deep underline-offset-4 hover:underline">
                {c.contact_email}
              </a>
            )}
            {c.contact_phone && (
              <a href={`tel:${c.contact_phone.replace(/[^+\d]/g, '')}`} className="block text-sprint-deep underline-offset-4 hover:underline">
                {c.contact_phone}
              </a>
            )}
          </Fact>
        )}
      </dl>

      {c.about && (
        <section aria-labelledby="about" className="mt-12">
          <h2 id="about" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            About
          </h2>
          <p className="mt-4 max-w-[68ch] whitespace-pre-line leading-relaxed">{c.about}</p>
        </section>
      )}

      <section aria-labelledby="steps" className="mt-12">
        <h2 id="steps" className="flex scroll-mt-24 items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Get the meet ready
          <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">
            {steps.filter((s) => s.done).length} of {steps.length} done
          </span>
        </h2>
        <p className="mt-3 max-w-[62ch] text-[16px] text-muted-foreground">
          {nextStep === -1
            ? 'Every step is done. Well run.'
            : 'Six steps from an empty meet to official results. Do them in order; the blue one is next.'}
        </p>
        <ol className="mt-4">
          {steps.map((s, i) => (
            <StepRow key={s.title} step={s} number={i + 1} next={i === nextStep} canManage={canManage} />
          ))}
        </ol>
      </section>

      {canDelete && c.status === 'draft' && (
        <div className="mt-16 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-6">
          <p className="text-[15px] text-muted-foreground">Created this by mistake? Drafts can be deleted.</p>
          <ConfirmAction
            action={deleteCompetition}
            fields={{ id: c.id }}
            label="Delete draft"
            question="Delete for good?"
            confirmLabel="Yes, delete"
            pendingLabel="Deleting…"
            summary={c.name}
          />
        </div>
      )}
    </main>
  )
}

type Step = { title: string; done: boolean; detail: string; href: string | null; action: string; review: string; button?: React.ReactNode }

/** One step of getting a meet ready, like a lane on a start list: number, what to do, how far it is, and a way there. */
function StepRow({ step, number, next, canManage }: { step: Step; number: number; next: boolean; canManage: boolean }) {
  return (
    <li
      aria-current={next ? 'step' : undefined}
      className={cn(
        'relative grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 border-b border-border py-4 pl-3 pr-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-center',
        next && 'bg-ice/70',
      )}
    >
      {next && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-sprint-deep" />}
      <span
        className={cn(
          'flex size-9 items-center justify-center rounded-full font-display text-[18px] font-bold tabular-nums',
          step.done ? 'bg-sprint-deep text-white' : next ? 'border-2 border-sprint-deep text-sprint-deep' : 'border border-border text-muted-foreground',
        )}
      >
        {step.done ? <Check aria-hidden="true" className="size-5" strokeWidth={2.5} /> : number}
      </span>
      <div className="min-w-0">
        <p className={cn('font-semibold', step.done ? 'text-night/80' : 'text-night')}>
          {step.title}
          <span className="sr-only">{step.done ? ', done' : next ? ', do this next' : ', not done yet'}</span>
        </p>
        <p className="mt-0.5 text-[15px] text-muted-foreground">{step.detail}</p>
      </div>
      {step.button && canManage && <div className="col-start-2 sm:col-start-3">{step.button}</div>}
      {step.href &&
        (next && canManage ? (
          <Button asChild size="sm" className="col-start-2 justify-self-start sm:col-start-3">
            <Link href={step.href}>{step.action}</Link>
          </Button>
        ) : (
          // Every other step is a quiet link, so the one button on the list is the step to do next.
          <Link
            href={step.href}
            className="crumb col-start-2 justify-self-start text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline sm:col-start-3"
          >
            {step.done || !canManage ? step.review : step.action}
          </Link>
        ))}
    </li>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold text-night">{children}</dd>
    </div>
  )
}

function StatusButton({ id, change, label, primary = false }: { id: string; change: string; label: string; primary?: boolean }) {
  return (
    <form action={changeCompetitionStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="change" value={change} />
      <Button type="submit" size="sm" variant={primary ? 'default' : 'outline'}>
        {label}
      </Button>
    </form>
  )
}
