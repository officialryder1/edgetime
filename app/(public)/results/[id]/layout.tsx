import { FileText } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PublicTabs } from '@/components/results/public-tabs'
import { buttonVariants } from '@/components/ui/button'
import { Flag } from '@/components/ui/flag'
import { bannerUrl } from '@/lib/banners'
import { formatCompetitionDay, formatCompetitionTime, registrationWindow, zoneName } from '@/lib/competitions'
import { cn } from '@/lib/utils'
import { loadPublicCompetition } from './competition'

/** The competition's banner header and section tabs, shared by Results, Schedule, Events, Participants and About. */
export default async function PublicCompetitionLayout({ params, children }: LayoutProps<'/results/[id]'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const { competition: c, posts } = loaded
  const tz = c.timezone
  const days = formatCompetitionDay(c.starts_at, tz)
  const lastDay = formatCompetitionDay(c.ends_at, tz)
  const place = [c.indoor && 'Indoor', c.venue_name, c.city].filter(Boolean).join(', ')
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
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="text-[15px] text-line/75">
              Organized by {c.organizations?.name ?? 'an EdgeTime organization'}
              {c.status === 'cancelled' && <span className="ml-3 font-bold text-amber">This competition was cancelled.</span>}
            </p>
            {(c.sponsor_name || c.sponsor_logo_path) && <Sponsor c={c} />}
          </div>
          {(open || c.info_pdf_path) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {open && (
                <p className="text-[15px] text-line/75">
                  Registration closes {formatCompetitionDay(closesAt, tz)} at {formatCompetitionTime(closesAt, tz)} ({zoneName(tz)}).
                </p>
              )}
              {c.info_pdf_path && (
                <a href={bannerUrl(c.info_pdf_path)} target="_blank" rel="noopener" className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'border-line/45 text-line hover:bg-line/10 hover:text-line')}>
                  <FileText aria-hidden="true" className="size-5" />
                  Information PDF
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
              {open && (
                <Link href={`/register/${c.id}`} className={buttonVariants({ size: 'lg', variant: 'inverse' })}>
                  Register
                </Link>
              )}
            </div>
          )}
        </div>
      </header>
      <PublicTabs id={c.id} scoring={c.medal_table || c.athlete_points} news={posts > 0} sponsor={Boolean(c.sponsor_name || c.sponsor_logo_path)} />
      {children}
    </main>
  )
}

/** "Sponsored by" and the sponsor's logo on a white tile (logos are made for light backgrounds), linked to their site. */
function Sponsor({ c }: { c: { sponsor_name: string | null; sponsor_url: string | null; sponsor_logo_path: string | null } }) {
  const name = c.sponsor_name ?? 'our sponsor'
  const mark = c.sponsor_logo_path ? (
    <span className="relative block h-9 w-24 overflow-hidden rounded bg-white">
      <Image src={bannerUrl(c.sponsor_logo_path)} alt={c.sponsor_name ? `${c.sponsor_name} logo` : 'Sponsor logo'} fill sizes="96px" className="object-contain p-1" />
    </span>
  ) : (
    <span className="font-semibold text-line">{name}</span>
  )
  return (
    <p className="flex items-center gap-2.5 text-[15px] text-line/75">
      Sponsored by
      {c.sponsor_url ? (
        <a href={c.sponsor_url} target="_blank" rel="noopener noreferrer sponsored" className="rounded focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          {mark}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        mark
      )}
    </p>
  )
}
