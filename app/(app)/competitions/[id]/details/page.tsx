import { ChevronDown, CopyPlus, Files, FileText, Printer, UsersRound } from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { deleteCompetition } from '@/app/(app)/competitions/actions'
import { removeBanner, removeInfoPdf, removeSponsorLogo, uploadBanner, uploadInfoPdf, uploadSponsorLogo } from '@/app/(app)/competitions/banner-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import {
  CopyLink,
  DetailsProvider,
  DetailsSection,
  FileSetting,
  LongTextSetting,
  PlainRow,
  SelectSetting,
  SettingRow,
  SwitchSetting,
  TextSetting,
} from '@/components/competitions/details-fields'
import { DetailsIndex, type IndexItem } from '@/components/competitions/details-index'
import { AgeRow, AskedMarksRows, CheckInRow, DatesRow, RequestRows, ScoreByRow } from '@/components/competitions/details-settings'
import { RegistrationBoard } from '@/components/competitions/registration-board'
import { StatusControls } from '@/components/competitions/status-controls'
import { PageHeading } from '@/components/site/page-heading'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { BANNER_ERRORS, bannerUrl, PDF_ERRORS } from '@/lib/banners'
import { loadCompetition } from '@/lib/competition-access'
import {
  ABOUT_MAX,
  CITY_MAX,
  COMPETITION_COLUMNS,
  COMPETITION_NAME_MAX,
  competitionInput,
  formatCompetitionDay,
  formatCompetitionTime,
  LEVELS,
  POSTAL_CODE_MAX,
  PROFILES,
  registrationWindow,
  SEARCH_NAMES_MAX,
  SPONSOR_ABOUT_MAX,
  SPONSOR_NAME_MAX,
  SPONSOR_SOCIALS,
  STREET_MAX,
  timeZoneOptions,
  VENUE_MAX,
  zoneName,
} from '@/lib/competitions'
import { registrationRows } from '@/lib/registration-rows'
import { countryOptions, NIGERIAN_STATES, REGION_MAX } from '@/lib/orgs'
import { publicSiteUrl } from '@/lib/hosts'
import { siteOrigin } from '@/lib/site-origin'

export const metadata: Metadata = { title: 'Details — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  published: { tone: 'success', text: 'Published. Anyone can now find this competition on EdgeTime.' },
  unpublished: { tone: 'success', text: 'Moved back to draft. Only your organization can see it now.' },
  cancelled: { tone: 'success', text: 'Marked as cancelled. It stays listed so people know it is not going ahead.' },
  restored: { tone: 'success', text: 'Restored as a draft.' },
  'not-verified': { tone: 'error', text: 'This organization has not been verified yet, so the competition cannot be published.' },
  'not-allowed': { tone: 'error', text: 'That change was not made. You may not have permission, or the competition has changed.' },
}

/** What happened to a file, from ?banner=, ?logo= or ?pdf= after an upload. */
function fileNotice(code: unknown, what: string, errors: Record<string, string> = BANNER_ERRORS) {
  if (typeof code !== 'string') return null
  const text =
    code === 'saved' ? `${what} saved.` : code === 'removed' ? `${what} removed.` : errors[code]?.replace('banner', what.toLowerCase())
  return text ? (
    <div className="mb-3">
      <FormMessage tone={code in errors ? 'error' : 'success'}>{text}</FormMessage>
    </div>
  ) : null
}

/** Everything about the meet itself on one page. Each setting saves by itself (`saveDetails`). */
export default async function DetailsPage({ params, searchParams }: PageProps<'/competitions/[id]/details'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, canDelete, isStaff, isPlatformAdmin } = await loadCompetition(id, `/competitions/${id}/details`)
  const base = `/competitions/${c.id}`

  const entries = () => supabase.from('entries').select('id', { count: 'exact', head: true }).eq('competition_id', c.id)
  const [{ data: d }, { data: events }, { count: entered }, { count: scratched }, { count: waiting }, { data: progress }, origin, registration] = await Promise.all([
    supabase.from('competitions').select(`${COMPETITION_COLUMNS}, check_in, ask_pb, ask_sb, ask_seed, accept_automatically, limit_by, score_by, sponsor_logo_path, info_pdf_path`).eq('id', c.id).maybeSingle(),
    supabase.from('competition_events').select('id, event_rounds(id)').eq('competition_id', c.id),
    entries().eq('status', 'entered'),
    entries().eq('status', 'scratched'),
    supabase.from('registrations').select('id', { count: 'exact', head: true }).eq('competition_id', c.id).eq('status', 'pending'),
    supabase.rpc('public_round_progress', { p_competition: c.id }),
    siteOrigin(),
    // How many asked is for managers only.
    canManage ? registrationRows(supabase, c.id) : [],
  ])
  if (!d) notFound()

  const initial = { ...competitionInput(d), checkIn: d.check_in ? 'on' : '', askPb: d.ask_pb ? 'on' : '', askSb: d.ask_sb ? 'on' : '', askSeed: d.ask_seed ? 'on' : '', autoAccept: d.accept_automatically ? 'on' : '', scoreBy: d.score_by, limitBy: d.limit_by }
  const { closesAt, open, closedText } = registrationWindow({ ...c, entries_close_at: d.entries_close_at })
  const rounds = (events ?? []).reduce((n, e) => n + e.event_rounds.length, 0)
  const withLists = (progress ?? []).filter((p) => p.heats > 0)
  const stats = [
    { label: 'Events', value: String(events?.length ?? 0) },
    { label: 'Entries', value: String(entered ?? 0) },
    { label: 'Scratched', value: String(scratched ?? 0) },
    { label: 'Requests waiting', value: String(waiting ?? 0) },
    { label: 'Rounds with a start list', value: `${withLists.length} of ${rounds}` },
    { label: 'Rounds with official results', value: `${withLists.filter((p) => p.official === p.heats).length} of ${rounds}` },
  ]
  const sponsorEmpty = !d.sponsor_logo_path && Object.entries(d).every(([k, v]) => !k.startsWith('sponsor_') || !v)
  const items: IndexItem[] = [
    { id: 'general', label: 'General' },
    { id: 'registration', label: 'Registration' },
    { id: 'image', label: 'About and image', empty: !d.about && !c.banner_path },
    { id: 'contact', label: 'Contact', empty: !d.contact_email && !d.contact_phone },
    { id: 'location', label: 'Location', empty: !d.venue_name && !d.street_address && !d.city },
    { id: 'ages', label: 'Age groups' },
    { id: 'public-page', label: 'Public page' },
    ...(isStaff ? [{ id: 'timing', label: 'Timing system' }] : []),
    { id: 'sponsor', label: 'Sponsor', empty: sponsorEmpty },
    ...(isStaff ? [{ id: 'statistics', label: 'Statistics' }] : []),
  ]
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined
  const publicUrl = new URL(`/results/${c.id}`, publicSiteUrl() ?? origin).toString()

  const actions = isStaff ? (
    <div className="grid items-start gap-2 sm:grid-cols-2 xl:grid-cols-1">
      {canDelete && (
        <ActionLink href={`/organizations/${org.id}/competitions/new?from=${c.id}`} icon={<CopyPlus />}>
          Use as template
        </ActionLink>
      )}
      {canManage && (
        <ActionLink href={`${base}/access`} icon={<UsersRound />}>
          People and access
        </ActionLink>
      )}
      <ActionMenu label="Print" icon={<Printer />}>
        <Link href={`${base}/schedule/print`}>Schedule</Link>
        <Link href={`${base}/check-in/print`}>Checked-in athletes</Link>
        <Link href={`${base}/start-lists/print?round=all`}>All start lists</Link>
        <Link href={`${base}/results`}>Results, round by round</Link>
        <Link href={`${base}/scoring/print`}>Medal table</Link>
        <Link href={`${base}/participants/print`}>Bib list</Link>
      </ActionMenu>
      {canManage && (
        <ActionMenu label="Files" icon={<Files />}>
          {canDelete && <Link href={`/organizations/${org.id}/athletes`}>Add athletes from a file</Link>}
          {isPlatformAdmin && (
            <a href={`${base}/participants/bibs.csv`} download>
              Download bib numbers (CSV)
            </a>
          )}
          <Link href={`${base}/timing`}>Timing files (being built)</Link>
        </ActionMenu>
      )}
    </div>
  ) : null

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="details" staff={isStaff} manage={canManage} />
      {!canManage && (
        <p className="mt-6 max-w-[62ch] text-[16px] text-muted-foreground">
          You can read these. Only the organization’s admins and this competition’s managers can change them.
        </p>
      )}

      {actions && <div className="mt-6 xl:hidden">{actions}</div>}
      <DetailsIndex items={items} layout="strip" />

      <div className="mt-8 grid gap-10 xl:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="hidden xl:block">
          <div className="sticky top-8 grid max-h-[calc(100dvh-4rem)] gap-6 overflow-y-auto pb-2 pl-px [scrollbar-width:thin]">
            <DetailsIndex items={items} layout="side" />
            {actions}
          </div>
        </aside>

        <DetailsProvider id={c.id} initial={initial} canEdit={canManage}>
          <div className="grid min-w-0 gap-10">
            <DetailsSection
              id="general"
              title="General"
              aside={
                canDelete && c.status === 'draft' ? (
                  <ConfirmAction action={deleteCompetition} fields={{ id: c.id }} label="Delete draft" question="Delete for good?" confirmLabel="Yes, delete" pendingLabel="Deleting…" summary={c.name} />
                ) : undefined
              }
            >
              <PlainRow label="Status">
                <StatusControls meet={c} org={org} canManage={canManage} from="details" />
              </PlainRow>
              <PlainRow label="Public link">
                <CopyLink url={publicUrl} />
                {c.status === 'draft' && <p className="mt-1.5 text-sm text-muted-foreground">Works for everyone once the meet is published. Until then only your team can open it.</p>}
              </PlainRow>
              <PlainRow label="Organization">
                <p className="text-[16px] text-night md:pt-2">{org.name}</p>
              </PlainRow>
              <SettingRow label="Competition name" htmlFor="name" hint="As athletes and spectators will see it.">
                <TextSetting name="name" maxLength={COMPETITION_NAME_MAX} />
              </SettingRow>
              <SettingRow label="Other names for search" htmlFor="searchNames" hint="Short names or old names people may type, such as BOC 2027. One per line. They help people find the meet and are never shown.">
                <LongTextSetting name="searchNames" maxLength={SEARCH_NAMES_MAX} rows={2} />
              </SettingRow>
              <SettingRow label="Event type" htmlFor="profile">
                <SelectSetting name="profile" options={PROFILES} />
              </SettingRow>
              <SettingRow label="Level" htmlFor="level">
                <SelectSetting name="level" options={LEVELS} />
              </SettingRow>
              <DatesRow />
              <CheckInRow />
              <ScoreByRow />
            </DetailsSection>

            <DetailsSection
              id="registration"
              title="Registration"
              description={
                <>
                  How athletes and coaches sign up on the public site.{' '}
                  <span className="font-semibold text-night">
                    {c.status === 'draft'
                      ? 'Nobody can sign up yet: the meet is still a draft.'
                      : open
                        ? `Open until ${formatCompetitionDay(closesAt, c.timezone)}, ${formatCompetitionTime(closesAt, c.timezone)} (${zoneName(c.timezone)}).`
                        : closedText}
                  </span>{' '}
                  {canManage && (
                    <Link href={`${base}/entries?view=requests`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                      See who asked
                    </Link>
                  )}
                </>
              }
            >
              <RequestRows />
              {canManage && (
                <div className="py-4">
                  <h4 className="text-[15px] font-semibold text-night">Each event</h4>
                  <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
                    Tick the events that take requests. While requests are off, ticking one turns them on for that event only. A closed or full event takes no more requests, but you can still add athletes yourself. An
                    athlete below an entry standard can still ask, and waits for you to decide. Events with a standard always ask for a best.
                  </p>
                  {registration.length === 0 ? (
                    <p className="mt-3 text-[15px]">
                      No events yet.{' '}
                      <Link href={`${base}/events`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                        Add events first.
                      </Link>
                    </p>
                  ) : (
                    <RegistrationBoard rows={registration} />
                  )}
                </div>
              )}
              <AskedMarksRows />
              <PlainRow label="Information PDF" id="information">
                {fileNotice(query.pdf, 'Information PDF', PDF_ERRORS)}
                <FileSetting
                  id="pdf-file"
                  name="pdf"
                  competitionId={c.id}
                  upload={uploadInfoPdf}
                  remove={removeInfoPdf}
                  has={Boolean(d.info_pdf_path)}
                  what="PDF"
                  hint="One PDF, at most 5 MB: the technical manual, prices or directions. Everyone can open it from the top of the public page."
                  pdf
                >
                  {d.info_pdf_path ? (
                    <a href={bannerUrl(d.info_pdf_path)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-2 text-[16px] font-semibold text-sprint-deep underline-offset-4 hover:underline">
                      <FileText aria-hidden="true" className="size-5" />
                      Open the PDF
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : (
                    <p className="text-[16px] text-muted-foreground md:pt-2">No PDF yet</p>
                  )}
                </FileSetting>
              </PlainRow>
            </DetailsSection>

            <DetailsSection id="image" title="About and image">
              <SettingRow label="About" htmlFor="about" hint="Entry rules, what to bring, how to get there. It shows on the public page.">
                <LongTextSetting name="about" maxLength={ABOUT_MAX} rows={6} />
              </SettingRow>
              <PlainRow label="Banner image">
                {fileNotice(query.banner, 'Banner')}
                <FileSetting
                  id="banner-file"
                  name="banner"
                  competitionId={c.id}
                  upload={uploadBanner}
                  remove={removeBanner}
                  has={Boolean(c.banner_path)}
                  what="banner"
                  hint="JPEG, PNG or WebP, at most 2 MB. A wide picture works best, about 1600 × 800, with the name or logo in the middle."
                >
                  <div className="relative grid aspect-[3/1] place-items-center overflow-hidden rounded-md bg-night">
                    {c.banner_path ? (
                      <Image src={bannerUrl(c.banner_path)} alt="The meet’s banner" fill sizes="(min-width: 768px) 620px, 100vw" className="object-cover" />
                    ) : (
                      <p className="px-6 text-center text-[15px] text-line/80">No banner yet</p>
                    )}
                  </div>
                </FileSetting>
              </PlainRow>
            </DetailsSection>

            <DetailsSection id="contact" title="Contact" description="Who athletes and coaches can ask. Both show on the public page.">
              <SettingRow label="Email" htmlFor="contactEmail">
                <TextSetting name="contactEmail" type="email" autoComplete="email" />
              </SettingRow>
              <SettingRow label="Phone" htmlFor="contactPhone">
                <TextSetting name="contactPhone" type="tel" autoComplete="tel" />
              </SettingRow>
            </DetailsSection>

            <DetailsSection id="location" title="Location">
              <SettingRow label="Venue" htmlFor="venue" hint="Stadium, school field or start line.">
                <TextSetting name="venue" maxLength={VENUE_MAX} />
              </SettingRow>
              <SettingRow label="Street address" htmlFor="streetAddress" hint="So visitors can find the gate. It shows on the About tab of the public page.">
                <TextSetting name="streetAddress" maxLength={STREET_MAX} autoComplete="street-address" />
              </SettingRow>
              <SettingRow label="Postal code" htmlFor="postalCode">
                <TextSetting name="postalCode" maxLength={POSTAL_CODE_MAX} autoComplete="postal-code" />
              </SettingRow>
              <SettingRow label="Town or city" htmlFor="city">
                <TextSetting name="city" maxLength={CITY_MAX} autoComplete="address-level2" />
              </SettingRow>
              <SettingRow label="State or region" htmlFor="region">
                <TextSetting name="region" maxLength={REGION_MAX} list={d.country_code === 'NG' ? 'details-ng-states' : undefined} autoComplete="address-level1" />
                <datalist id="details-ng-states">
                  {NIGERIAN_STATES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </SettingRow>
              <SettingRow label="Country" htmlFor="country">
                <SelectSetting name="country" options={countryOptions().map((o) => ({ value: o.code, label: o.name }))} />
              </SettingRow>
              <SettingRow label="Time zone" htmlFor="timezone" hint="The clock at the venue. The meet keeps the times you typed when you change it.">
                <SelectSetting name="timezone" options={timeZoneOptions().map((z) => ({ value: z, label: z.replaceAll('_', ' ') }))} />
              </SettingRow>
            </DetailsSection>

            <DetailsSection
              id="ages"
              title="Age groups"
              description={
                <>
                  Which day an athlete’s age is worked out on, for events such as U18. Only athletes who fit can enter. You choose the age groups themselves on the{' '}
                  <Link href={`${base}/schedule`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                    Schedule page
                  </Link>
                  .
                </>
              }
            >
              <AgeRow initial={d.age_counted} />
            </DetailsSection>

            <DetailsSection id="public-page" title="Public page" description="Extras spectators see on the competition’s page.">
              <SettingRow label="Live stream link" htmlFor="streamUrl" hint="YouTube, Facebook or any https:// address. It puts a Watch live button on the page.">
                <TextSetting name="streamUrl" type="url" inputMode="url" maxLength={300} />
              </SettingRow>
              <SettingRow label="Scratched athletes" htmlFor="hideScratched" hint="Athletes who withdrew. You always see them here.">
                <SwitchSetting name="hideScratched" on="Hidden from the public list" off="Shown on the public list" />
              </SettingRow>
            </DetailsSection>

            {isStaff && (
              <DetailsSection id="timing" title="Timing system">
                <PlainRow label="Camera timing">
                  <p className="text-[16px] text-night md:pt-2">
                    Being built. Do not rely on it at a real meet yet. Until it is ready, enter times on the{' '}
                    <Link href={`${base}/results`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                      Results page
                    </Link>
                    .
                  </p>
                </PlainRow>
              </DetailsSection>
            )}

            <DetailsSection id="sponsor" title="Sponsor" description="Who supports your meet. With a name or logo, the public page gets a Sponsor tab. Leave it empty if there is none.">
              <PlainRow label="Logo">
                {fileNotice(query.logo, 'Sponsor logo')}
                <FileSetting
                  id="logo-file"
                  name="logo"
                  competitionId={c.id}
                  upload={uploadSponsorLogo}
                  remove={removeSponsorLogo}
                  has={Boolean(d.sponsor_logo_path)}
                  what="logo"
                  hint="JPEG, PNG or WebP, at most 2 MB. It is shown whole on white, never cropped."
                >
                  <div className="relative grid aspect-[3/2] w-48 max-w-full place-items-center overflow-hidden rounded-md border border-border bg-white">
                    {d.sponsor_logo_path ? (
                      <Image src={bannerUrl(d.sponsor_logo_path)} alt={d.sponsor_name ? `${d.sponsor_name} logo` : 'Sponsor logo'} fill sizes="192px" className="object-contain p-4" />
                    ) : (
                      <p className="text-sm text-muted-foreground">No logo yet</p>
                    )}
                  </div>
                </FileSetting>
              </PlainRow>
              <SettingRow label="Sponsor’s name" htmlFor="sponsorName">
                <TextSetting name="sponsorName" maxLength={SPONSOR_NAME_MAX} />
              </SettingRow>
              <SettingRow label="About the sponsor" htmlFor="sponsorAbout" hint="A few lines on who they are and what they do.">
                <LongTextSetting name="sponsorAbout" maxLength={SPONSOR_ABOUT_MAX} />
              </SettingRow>
              <SettingRow label="Website" htmlFor="sponsorUrl" hint="Starts with https://">
                <TextSetting name="sponsorUrl" type="url" inputMode="url" maxLength={300} />
              </SettingRow>
              <SettingRow label="Sponsor’s email" htmlFor="sponsorEmail">
                <TextSetting name="sponsorEmail" type="email" autoComplete="off" />
              </SettingRow>
              <SettingRow label="Sponsor’s phone" htmlFor="sponsorPhone">
                <TextSetting name="sponsorPhone" type="tel" autoComplete="off" />
              </SettingRow>
              {SPONSOR_SOCIALS.map((s) => (
                <SettingRow key={s.field} label={s.label} htmlFor={s.field}>
                  <TextSetting name={s.field} type="url" inputMode="url" placeholder={s.example} maxLength={300} />
                </SettingRow>
              ))}
            </DetailsSection>

            {isStaff && (
              <DetailsSection id="statistics" title="Statistics">
                <dl className="grid gap-x-10 sm:grid-cols-2">
                  {stats.map((s) => (
                    <div key={s.label} className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="text-[15px] text-muted-foreground">{s.label}</dt>
                      <dd className="font-display text-[20px] font-bold tabular-nums text-night">{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </DetailsSection>
            )}
          </div>
        </DetailsProvider>
      </div>
    </main>
  )
}

const ACTION =
  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md border border-input bg-line px-3.5 text-[15px] font-semibold text-sprint-deep transition-colors hover:border-sprint-deep hover:bg-ice [&_svg]:size-[18px] [&_svg]:shrink-0'

function ActionLink({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} className={ACTION}>
      <span aria-hidden="true">{icon}</span>
      {children}
    </Link>
  )
}

/** A button that opens its choices underneath. */
function ActionMenu({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <details className="group min-w-0">
      <summary className={`${ACTION} list-none [&::-webkit-details-marker]:hidden`}>
        <span aria-hidden="true">{icon}</span>
        <span className="flex-1">{label}</span>
        <ChevronDown aria-hidden="true" className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="ml-4 mt-1 grid border-l border-border [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-r-md [&_a]:px-3.5 [&_a]:text-[15px] [&_a]:font-medium [&_a]:text-night hover:[&_a]:text-sprint-deep xl:[&_a]:min-h-9">
        {children}
      </div>
    </details>
  )
}
