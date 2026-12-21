import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ExternalLink, Globe, Mail, Phone } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { bannerUrl } from '@/lib/banners'
import { SPONSOR_SOCIALS } from '@/lib/competitions'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/sponsor'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: sponsor — EdgeTime` : 'Sponsor — EdgeTime' }
}

const OUT = { target: '_blank', rel: 'noopener noreferrer sponsored' } as const

function Contact({ href, icon, label, children, external }: { href: string; icon: ReactNode; label: string; children: ReactNode; external?: boolean }) {
  return (
    <li>
      <a
        href={href}
        {...(external && OUT)}
        className="flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-[16px] text-night hover:bg-line focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-ice text-sprint-deep">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
          <span className="block truncate font-medium">{children}</span>
        </span>
        {external && <span className="sr-only"> (opens in a new tab)</span>}
      </a>
    </li>
  )
}

/** The meet's sponsor on a page of its own: logo, the organizer's write-up and how to reach them (the tab shows only when there is a sponsor). */
export default async function PublicSponsorPage({ params }: PageProps<'/results/[id]/sponsor'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const c = loaded.competition
  if (!c.sponsor_name && !c.sponsor_logo_path) notFound()
  const name = c.sponsor_name
  const socials = SPONSOR_SOCIALS.filter((s) => c[s.column])
  const hasContact = Boolean(c.sponsor_url || c.sponsor_email || c.sponsor_phone || socials.length)
  const site = c.sponsor_url?.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')

  return (
    <div className="mt-8">
      <section aria-labelledby="sponsor" className="grid items-center gap-6 rounded-xl border border-border bg-white p-5 sm:p-8 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:gap-10">
        {c.sponsor_logo_path && (
          // Logos are made for light backgrounds, so the card stays white.
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-white">
            <Image src={bannerUrl(c.sponsor_logo_path)} alt={name ? `${name} logo` : 'Sponsor logo'} fill priority sizes="(min-width: 768px) 352px, 100vw" className="object-contain p-5 sm:p-8" />
          </div>
        )}
        <div>
          <p className="text-[14px] font-semibold uppercase tracking-[0.12em] text-sprint-deep">Official sponsor</p>
          <h2 id="sponsor" className="mt-1 text-[34px] font-extrabold italic leading-tight text-night text-balance sm:text-[44px]">
            {name ?? 'Our sponsor'}
          </h2>
          <p className="mt-2 max-w-[50ch] text-[16px] text-muted-foreground">Proudly supporting {c.name}.</p>
          {c.sponsor_url && (
            <a href={c.sponsor_url} {...OUT} className={buttonVariants({ size: 'lg', className: 'mt-5 gap-2' })}>
              Visit {name ?? 'the sponsor'}
              <ExternalLink aria-hidden="true" className="size-4" strokeWidth={2} />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </section>

      {(c.sponsor_about || hasContact) && (
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
          {c.sponsor_about && (
            <section aria-labelledby="sponsor-about">
              <h2 id="sponsor-about" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
                About {name ?? 'the sponsor'}
              </h2>
              <div className="mt-4 grid max-w-[68ch] gap-4 text-[17px] leading-relaxed text-night">
                {c.sponsor_about.split(/\n\s*\n/).map((para, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {para.trim()}
                  </p>
                ))}
              </div>
            </section>
          )}
          {hasContact && (
            <section aria-labelledby="sponsor-contact" className={c.sponsor_about ? undefined : 'lg:col-span-2 lg:max-w-md'}>
              <h2 id="sponsor-contact" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
                Get in touch
              </h2>
              <ul className="mt-3 grid gap-1">
                {c.sponsor_url && site && (
                  <Contact href={c.sponsor_url} external icon={<Globe className="size-4" strokeWidth={2} />} label="Website">
                    {site}
                  </Contact>
                )}
                {c.sponsor_email && (
                  <Contact href={`mailto:${c.sponsor_email}`} icon={<Mail className="size-4" strokeWidth={2} />} label="Email">
                    {c.sponsor_email}
                  </Contact>
                )}
                {c.sponsor_phone && (
                  <Contact href={`tel:${c.sponsor_phone.replace(/[^\d+]/g, '')}`} icon={<Phone className="size-4" strokeWidth={2} />} label="Phone">
                    {c.sponsor_phone}
                  </Contact>
                )}
              </ul>
              {socials.length > 0 && (
                <>
                  <h3 className="mt-5 text-[15px] font-semibold text-night">Follow {name ?? 'them'}</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {socials.map((s) => (
                      <li key={s.column}>
                        <a
                          href={c[s.column]!}
                          {...OUT}
                          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-white px-4 text-[15px] font-semibold text-night hover:border-sprint-deep hover:text-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                        >
                          {s.label}
                          <ExternalLink aria-hidden="true" className="size-3.5" strokeWidth={2} />
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
