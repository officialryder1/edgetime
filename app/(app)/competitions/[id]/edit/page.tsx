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
import { removeBanner, uploadBanner } from '../../banner-actions'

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
        'id, name, profile, level, starts_at, ends_at, entries_close_at, timezone, venue_name, city, region, country_code, about, contact_email, contact_phone, organization_id, banner_path',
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
          <div className="relative mt-5 aspect-[3/1] overflow-hidden rounded-lg border border-border bg-night">
            {c.banner_path ? (
              <Image src={bannerUrl(c.banner_path)} alt="" fill sizes="(min-width: 768px) 704px, 100vw" className="object-cover" />
            ) : (
              <p className="absolute inset-0 grid place-items-center px-6 text-center text-[15px] text-line/70">
                No banner yet. Once added, it shows on the competition page and in the lists of competitions.
              </p>
            )}
          </div>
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
                JPEG, PNG or WebP, at most 2 MB. Wide images work best, about 1500 × 500 pixels.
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
            }}
            countries={countryOptions()}
            timeZones={timeZoneOptions()}
            withDetails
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
