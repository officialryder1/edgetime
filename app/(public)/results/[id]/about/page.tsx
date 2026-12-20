import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { bannerUrl } from '@/lib/banners'
import { formatCompetitionDay, formatCompetitionTime, zoneName } from '@/lib/competitions'
import { countryName } from '@/lib/orgs'
import { loadPublicCompetition, registrationWindow } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/about'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: about — EdgeTime` : 'About — EdgeTime' }
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
      <dt className="text-[15px] font-semibold text-night/70">{label}</dt>
      <dd className="text-[17px] text-night">{children}</dd>
    </div>
  )
}

const LINK = 'font-medium text-sprint-deep underline-offset-4 hover:underline'

/** What, when, where and who to ask, with the organizer's own notes. */
export default async function PublicAboutPage({ params }: PageProps<'/results/[id]/about'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const c = loaded.competition
  const tz = c.timezone
  const at = (iso: string) => `${formatCompetitionDay(iso, tz)}, ${formatCompetitionTime(iso, tz)}`
  const { closesAt, open } = registrationWindow(c)
  // A city that is also its state (Abuja, Lagos) is named once.
  const place = [...new Set([c.venue_name, c.city, c.region, countryName(c.country_code)].filter(Boolean))].join(', ')
  const sameDay = formatCompetitionDay(c.starts_at, tz) === formatCompetitionDay(c.ends_at, tz)

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
      <section aria-labelledby="details">
        <h2 id="details" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
          Details
        </h2>
        <dl className="divide-y divide-border border-b border-border">
          <Item label="When">
            {at(c.starts_at)} to {sameDay ? formatCompetitionTime(c.ends_at, tz) : at(c.ends_at)}
            <span className="block text-[15px] text-muted-foreground">{zoneName(tz)}</span>
          </Item>
          {place && <Item label="Where">{place}</Item>}
          <Item label="Organizer">{c.organizations?.name ?? 'An EdgeTime organization'}</Item>
          <Item label="Registration">
            {c.status === 'cancelled' ? 'Cancelled' : open ? `Open until ${at(closesAt)}` : `Closed ${at(closesAt)}`}
          </Item>
          {c.stream_url && (
            <Item label="Live stream">
              <a
                href={c.stream_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-live px-4 font-semibold text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                Watch live<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Item>
          )}
          {(c.sponsor_name || c.sponsor_logo_path) && (
            <Item label="Sponsor">
              {c.sponsor_logo_path && (
                <span className="relative mb-2 block h-16 w-40 overflow-hidden rounded-md border border-border bg-white">
                  <Image src={bannerUrl(c.sponsor_logo_path)} alt={`${c.sponsor_name ?? 'Sponsor'} logo`} fill sizes="160px" className="object-contain p-2" />
                </span>
              )}
              {!c.sponsor_name ? null : c.sponsor_url ? (
                <a href={c.sponsor_url} target="_blank" rel="noopener noreferrer sponsored" className={LINK}>
                  {c.sponsor_name}
                </a>
              ) : (
                c.sponsor_name
              )}
            </Item>
          )}
          {c.contact_email && (
            <Item label="Email">
              <a href={`mailto:${c.contact_email}`} className={LINK}>
                {c.contact_email}
              </a>
            </Item>
          )}
          {c.contact_phone && (
            <Item label="Phone">
              <a href={`tel:${c.contact_phone.replace(/[^\d+]/g, '')}`} className={LINK}>
                {c.contact_phone}
              </a>
            </Item>
          )}
        </dl>
      </section>
      <section aria-labelledby="notes">
        <h2 id="notes" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
          From the organizers
        </h2>
        {c.about ? (
          <p className="mt-4 max-w-[68ch] whitespace-pre-line text-[17px] leading-relaxed text-night">{c.about}</p>
        ) : (
          <p className="mt-4 text-[17px] text-muted-foreground">No notes yet.</p>
        )}
      </section>
    </div>
  )
}
