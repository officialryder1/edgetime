import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompetitionForm } from '@/components/competitions/competition-form'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { requireViewer } from '@/lib/auth/session'
import { BANNER_ERRORS, bannerUrl } from '@/lib/banners'
import { timeZoneOptions, utcToLocal } from '@/lib/competitions'
import { countryOptions } from '@/lib/orgs'
import { updateCompetition } from '../../actions'
import { removeBanner, removeSponsorLogo, uploadBanner, uploadSponsorLogo } from '../../banner-actions'

export const metadata: Metadata = { title: 'Edit competition — EdgeTime' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function EditCompetitionPage({ params, searchParams }: PageProps<'/competitions/[id]/edit'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const { supabase, user, isPlatformAdmin } = await requireViewer(`/competitions/${id}/edit`)

  const [{ data: c }, { data: roles }] = await Promise.all([
    supabase
      .from('competitions')
      .select(
        'id, name, profile, level, starts_at, ends_at, entries_close_at, timezone, venue_name, city, region, country_code, about, contact_email, contact_phone, stream_url, sponsor_name, sponsor_url, sponsor_logo_path, sponsor_about, sponsor_email, sponsor_phone, sponsor_facebook, sponsor_x, sponsor_instagram, sponsor_linkedin, hide_scratched, age_counted, age_date, organization_id, banner_path',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase.from('role_assignments').select('role, organization_id, competition_id').eq('user_id', user.id),
  ])
  if (!c) notFound()

  const canManage =
    isPlatformAdmin ||
    (roles ?? []).some(
      (r) =>
        (r.role === 'org_admin' && r.organization_id === c.organization_id) ||
        (r.role === 'competition_manager' && r.competition_id === c.id),
    )

  const start = utcToLocal(c.starts_at, c.timezone)
  const end = utcToLocal(c.ends_at, c.timezone)
  const close = c.entries_close_at ? utcToLocal(c.entries_close_at, c.timezone) : null
  const bannerNotice =
    typeof query.banner !== 'string'
      ? null
      : query.banner === 'saved'
        ? { tone: 'success' as const, text: 'Banner saved. It shows on the competition page and in the lists of competitions.' }
        : query.banner === 'removed'
          ? { tone: 'success' as const, text: 'Banner removed.' }
          : query.banner in BANNER_ERRORS
            ? { tone: 'error' as const, text: BANNER_ERRORS[query.banner as keyof typeof BANNER_ERRORS] }
            : null

  const logoNotice =
    typeof query.logo !== 'string'
      ? null
      : query.logo === 'saved'
        ? { tone: 'success' as const, text: 'Sponsor logo saved. It shows on the competition page, beside the sponsor’s name.' }
        : query.logo === 'removed'
          ? { tone: 'success' as const, text: 'Sponsor logo removed.' }
          : query.logo in BANNER_ERRORS
            ? { tone: 'error' as const, text: BANNER_ERRORS[query.logo as keyof typeof BANNER_ERRORS].replace('banner', 'sponsor logo') }
            : null

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/competitions/${c.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {c.name}
        </Link>
      </p>
      <PageHeading title="Edit details" />

      {canManage && (
        <section aria-labelledby="banner" className="mt-10">
          <h2 id="banner" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Banner
          </h2>
          {bannerNotice && (
            <div className="mt-4">
              <FormMessage tone={bannerNotice.tone}>{bannerNotice.text}</FormMessage>
            </div>
          )}
          {c.banner_path ? (
            // The same image is cropped to different shapes, so show each one.
            <div className="mt-5 grid gap-4 sm:grid-cols-[15rem_minmax(0,1fr)]">
              {[
                { shape: 'aspect-[2/1]', label: 'On the competition cards', sizes: '240px' },
                { shape: 'aspect-[4/1]', label: 'Across the top of the competition page', sizes: '(min-width: 768px) 450px, 100vw' },
              ].map((p) => (
                <figure key={p.label}>
                  <div className={`relative ${p.shape} overflow-hidden rounded-lg border border-border bg-night`}>
                    <Image src={bannerUrl(c.banner_path!)} alt="" fill sizes={p.sizes} className="object-cover" />
                  </div>
                  <figcaption className="mt-1.5 text-sm text-muted-foreground">{p.label}</figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="relative mt-5 aspect-[3/1] overflow-hidden rounded-lg border border-border bg-night">
              <p className="absolute inset-0 grid place-items-center px-6 text-center text-[15px] text-line/70">
                No banner yet. Once added, it shows on the competition page and in the lists of competitions.
              </p>
            </div>
          )}
          <form action={uploadBanner} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <input type="hidden" name="competition_id" value={c.id} />
            <div className="grid gap-1.5">
              <label htmlFor="banner-file" className="text-[15px] font-semibold text-night">
                {c.banner_path ? 'Replace the banner' : 'Upload a banner'}
              </label>
              <input
                id="banner-file"
                name="banner"
                type="file"
                required
                accept="image/jpeg,image/png,image/webp"
                aria-describedby="banner-hint"
                className="block w-full text-[15px] text-night file:mr-3 file:h-10 file:rounded-md file:border file:border-input file:bg-line file:px-3 file:font-semibold file:text-night hover:file:border-sprint-deep"
              />
              <p id="banner-hint" className="text-sm text-muted-foreground">
                JPEG, PNG or WebP, at most 2 MB. Use a wide image of about 1600 × 800 pixels and keep the logo or name in the middle: the banner is cropped to a different shape on the cards and on the competition page, so a square logo or a tall poster gets cut off.
              </p>
            </div>
            <Button type="submit">Upload</Button>
          </form>
          {c.banner_path && (
            <form action={removeBanner} className="mt-2">
              <input type="hidden" name="competition_id" value={c.id} />
              <Button type="submit" size="sm" variant="ghost" className="text-muted-foreground">
                Remove the banner
              </Button>
            </form>
          )}
        </section>
      )}

      {canManage && (
        <section id="sponsor-logo" aria-labelledby="sponsor-logo-title" className="mt-12 scroll-mt-8">
          <h2 id="sponsor-logo-title" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
            Sponsor logo
          </h2>
          <p className="mt-3 max-w-[65ch] text-[15px] text-muted-foreground">
            The logo of the company or person who supports your meet. It shows at the top of the competition page and, large, on its
            Sponsor tab{c.sponsor_name ? `, with ${c.sponsor_name}’s write-up` : ''}. Type the sponsor’s name, write-up and links in the Sponsor part of the form below.
          </p>
          {logoNotice && (
            <div className="mt-4">
              <FormMessage tone={logoNotice.tone}>{logoNotice.text}</FormMessage>
            </div>
          )}
          <div className="mt-5 grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-start">
            <div className="relative grid aspect-[3/2] place-items-center overflow-hidden rounded-lg border border-border bg-white">
              {c.sponsor_logo_path ? (
                <Image src={bannerUrl(c.sponsor_logo_path)} alt={c.sponsor_name ? `${c.sponsor_name} logo` : 'Sponsor logo'} fill sizes="192px" className="object-contain p-4" />
              ) : (
                <p className="px-4 text-center text-sm text-muted-foreground">No logo yet</p>
              )}
            </div>
            <div>
              <form action={uploadSponsorLogo} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <input type="hidden" name="competition_id" value={c.id} />
                <div className="grid gap-1.5">
                  <label htmlFor="logo-file" className="text-[15px] font-semibold text-night">
                    {c.sponsor_logo_path ? 'Replace the logo' : 'Upload a logo'}
                  </label>
                  <input
                    id="logo-file"
                    name="logo"
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp"
                    aria-describedby="logo-hint"
                    className="block w-full text-[15px] text-night file:mr-3 file:h-10 file:rounded-md file:border file:border-input file:bg-line file:px-3 file:font-semibold file:text-night hover:file:border-sprint-deep"
                  />
                  <p id="logo-hint" className="text-sm text-muted-foreground">
                    JPEG, PNG or WebP, at most 2 MB. A PNG with a see-through background looks best; it is shown whole on a white
                    background, never cropped.
                  </p>
                </div>
                <Button type="submit">Upload</Button>
              </form>
              {c.sponsor_logo_path && (
                <form action={removeSponsorLogo} className="mt-2">
                  <input type="hidden" name="competition_id" value={c.id} />
                  <Button type="submit" size="sm" variant="ghost" className="text-muted-foreground">
                    Remove the logo
                  </Button>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="mt-10">
        {canManage ? (
          <CompetitionForm
            action={updateCompetition}
            hidden={{ id: c.id }}
            initial={{
              profile: c.profile,
              name: c.name,
              level: c.level,
              startDate: start.date,
              startTime: start.time,
              endDate: end.date,
              endTime: end.time,
              closeDate: close?.date ?? '',
              closeTime: close?.time ?? '',
              timezone: c.timezone,
              venue: c.venue_name ?? '',
              city: c.city ?? '',
              region: c.region ?? '',
              country: c.country_code,
              about: c.about ?? '',
              contactEmail: c.contact_email ?? '',
              contactPhone: c.contact_phone ?? '',
              streamUrl: c.stream_url ?? '',
              sponsorName: c.sponsor_name ?? '',
              sponsorUrl: c.sponsor_url ?? '',
              sponsorAbout: c.sponsor_about ?? '',
              sponsorEmail: c.sponsor_email ?? '',
              sponsorPhone: c.sponsor_phone ?? '',
              sponsorFacebook: c.sponsor_facebook ?? '',
              sponsorX: c.sponsor_x ?? '',
              sponsorInstagram: c.sponsor_instagram ?? '',
              sponsorLinkedin: c.sponsor_linkedin ?? '',
              hideScratched: c.hide_scratched ? 'on' : '',
              ageCounted: c.age_counted,
              ageDate: c.age_date ?? '',
            }}
            countries={countryOptions()}
            timeZones={timeZoneOptions()}
            submitLabel="Save changes"
            pendingLabel="Saving…"
          />
        ) : (
          <p className="max-w-[60ch] text-muted-foreground">
            Only the organization’s admins and this competition’s managers can edit it.
          </p>
        )}
      </div>
    </main>
  )
}
