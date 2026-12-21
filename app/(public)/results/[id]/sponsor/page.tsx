import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { ExternalLink } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { bannerUrl } from '@/lib/banners'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/sponsor'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: sponsor — EdgeTime` : 'Sponsor — EdgeTime' }
}

/** The meet's sponsor on a page of its own (the Sponsor tab shows only when the meet has one). */
export default async function PublicSponsorPage({ params }: PageProps<'/results/[id]/sponsor'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const c = loaded.competition
  if (!c.sponsor_name && !c.sponsor_logo_path) notFound()
  const name = c.sponsor_name

  return (
    <section aria-labelledby="sponsor" className="mt-8">
      <h2 id="sponsor" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
        Sponsored by
      </h2>
      <div className="mt-6 grid items-center gap-8 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] md:gap-12">
        {c.sponsor_logo_path && (
          // Logos are made for light backgrounds, so they always sit on white.
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-border bg-white shadow-sm">
            <Image src={bannerUrl(c.sponsor_logo_path)} alt={name ? `${name} logo` : 'Sponsor logo'} fill priority sizes="(min-width: 768px) 416px, 100vw" className="object-contain p-6 sm:p-10" />
          </div>
        )}
        <div>
          {name && <p className="font-display text-[34px] font-extrabold italic leading-tight text-night text-balance sm:text-[44px]">{name}</p>}
          <p className="mt-3 max-w-[50ch] text-[17px] text-muted-foreground">
            {c.organizations?.name ?? 'The organizer'} thanks {name ?? 'its sponsor'} for supporting {c.name}.
          </p>
          {c.sponsor_url && (
            <a href={c.sponsor_url} target="_blank" rel="noopener noreferrer sponsored" className={buttonVariants({ size: 'lg', className: 'mt-6 gap-2' })}>
              Visit {name ?? 'the sponsor'}
              <ExternalLink aria-hidden="true" className="size-4" strokeWidth={2} />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </section>
  )
}
