import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PublicTabs } from '@/components/results/public-tabs'
import { buttonVariants } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { bannerUrl } from '@/lib/banners'
import { formatCompetitionDay, formatCompetitionTime, zoneName } from '@/lib/competitions'
import { cn } from '@/lib/utils'
import { loadPublicCompetition, registrationWindow } from './competition'

/** The competition's banner header and section tabs, shared by Results, Schedule, Events, Participants and About. */
export default async function PublicCompetitionLayout({ params, children }: LayoutProps<'/results/[id]'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const c = loaded.competition
  const tz = c.timezone
  const days = formatCompetitionDay(c.starts_at, tz)
  const lastDay = formatCompetitionDay(c.ends_at, tz)
  const place = [c.venue_name, c.city].filter(Boolean).join(', ')
  const { closesAt, open } = registrationWindow(c)

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      {c.status === 'draft' && (
        <p className="mb-6 rounded-md border border-dashed border-night/30 bg-line px-4 py-3 text-[15px] text-night">
          Preview. This competition is a draft, so only your organization can see this page until it is published.
        </p>
      )}
      <p className="text-[15px]">
        <Link href="/results" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          All results
        </Link>
      </p>
      <header className="mt-4 overflow-hidden rounded-xl bg-night text-line">
        <div className="relative isolate flex min-h-[13rem] items-end bg-sprint-deep sm:min-h-[17rem]">
          {c.banner_path ? (
            <Image src={bannerUrl(c.banner_path)} alt="" fill priority sizes="(min-width: 1152px) 1088px, 100vw" className={cn('-z-20 object-cover', c.status === 'cancelled' && 'grayscale')} />
          ) : (
            <span
              aria-hidden="true"
              className="absolute inset-0 -z-20"
              style={{ backgroundImage: 'repeating-linear-gradient(180deg, rgb(255 255 255 / .22) 0 2px, transparent 2px 28px)' }}
            />
          )}
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/55 to-night/5" />
          <div className="w-full px-5 pb-5 pt-16 sm:px-8 sm:pb-7">
            <p className="flex items-center gap-2 text-[16px] font-semibold text-line/90">
              <Flag code={c.country_code} className="shadow-[0_0_0_1px_rgb(255_255_255/0.35)]" />
              <span>
                {days === lastDay ? days : `${days} to ${lastDay}`}
                {place && `, ${place}`}
              </span>
            </p>
            <h1 className="mt-2 max-w-[28ch] text-[34px] font-extrabold italic leading-[1.02] tracking-tight text-balance sm:text-[48px]">{c.name}</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line/15 px-5 py-4 sm:px-8">
          <p className="text-[15px] text-line/75">
            Organized by {c.organizations?.name ?? 'an EdgeTime organization'}
            {c.status === 'cancelled' && <span className="ml-3 font-bold text-amber">This competition was cancelled.</span>}
          </p>
          {open && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <p className="text-[15px] text-line/75">
                Registration closes {formatCompetitionDay(closesAt, tz)} at {formatCompetitionTime(closesAt, tz)} ({zoneName(tz)}).
              </p>
              <Link href={`/register/${c.id}`} className={buttonVariants({ size: 'lg', variant: 'inverse' })}>
                Register
              </Link>
            </div>
          )}
        </div>
      </header>
      <PublicTabs id={c.id} scoring={c.scoring_points.length > 0} />
      {children}
    </main>
  )
}
