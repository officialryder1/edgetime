// Labels and rules for competitions, shared by pages, forms and server actions.
// The database enforces the same limits (migration 20261215000000_competitions).
import type { Enums } from '@/lib/supabase/database.types'
import { COUNTRY_CODE_SET, REGION_MAX } from '@/lib/orgs'

export type CompetitionProfile = Enums<'competition_profile'>
export type CompetitionLevel = Enums<'competition_level'>
export type CompetitionStatus = Enums<'competition_status'>

/** Where a track and field meet is held (competitions.indoor). */
export const SETTINGS = [
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'indoor', label: 'Indoor' },
]

/** `soon`: the sport's events are in the catalogue but not offered yet (owner, 1 Jan 2027). Remove it to offer them. */
export const PROFILES: { value: CompetitionProfile; label: string; description: string; soon?: true }[] = [
  {
    value: 'track_and_field',
    label: 'Track and field',
    description: 'Sprints, hurdles, relays, distance on the track, jumps, throws and combined events.',
  },
  {
    value: 'road_race',
    label: 'Road race or cross country',
    description: 'Road running, cross country and trail. Fewer settings: no lanes, heats or field events.',
  },
  { value: 'tryouts', label: 'Tryouts', description: 'Selection trials, with all the track and field events.' },
  { value: 'crossfit', label: 'CrossFit', description: 'Coming soon.', soon: true },
  { value: 'cycling', label: 'Cycling', description: 'Coming soon.', soon: true },
  { value: 'greyhound_racing', label: 'Greyhound racing', description: 'Coming soon.', soon: true },
  { value: 'swimming', label: 'Swimming', description: 'Pool races, relays and open water.' },
  { value: 'rowing', label: 'Rowing', description: 'Coming soon.', soon: true },
  { value: 'canoeing', label: 'Canoeing', description: 'Coming soon.', soon: true },
  { value: 'horse_racing', label: 'Horse racing', description: 'Coming soon.', soon: true },
]

/** Whose events a meet offers (event_definitions.sport): the athletics kinds of meet share one list. */
export const sportOf = (p: CompetitionProfile): CompetitionProfile => (p === 'road_race' || p === 'tryouts' ? 'track_and_field' : p)

export const PROFILE_LABEL = Object.fromEntries(PROFILES.map((p) => [p.value, p.label])) as Record<
  CompetitionProfile,
  string
>

export const LEVELS: { value: CompetitionLevel; label: string }[] = [
  { value: 'school', label: 'Educational institution' },
  { value: 'club', label: 'Club or open meet' },
  { value: 'state', label: 'State or regional' },
  { value: 'national', label: 'National' },
  { value: 'international', label: 'International' },
]

export const LEVEL_LABEL = Object.fromEntries(LEVELS.map((l) => [l.value, l.label])) as Record<CompetitionLevel, string>

export const STATUS_LABEL: Record<CompetitionStatus, string> = {
  draft: 'Draft',
  published: 'Public',
  cancelled: 'Cancelled',
}

export const COMPETITION_NAME_MIN = 3
export const COMPETITION_NAME_MAX = 200
export const VENUE_MAX = 200
export const STREET_MAX = 200
export const POSTAL_CODE_MAX = 20
export const SEARCH_NAMES_MAX = 500
export const CITY_MAX = 100
export const ABOUT_MAX = 5000
export const DEFAULT_TIME_ZONE = 'Africa/Lagos'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[0-9 ()-]{6,30}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export function isProfile(v: string): v is CompetitionProfile {
  return PROFILES.some((p) => p.value === v)
}
export function isLevel(v: string): v is CompetitionLevel {
  return LEVELS.some((l) => l.value === v)
}

/** Time zones the runtime knows, with West Africa first because most meets are there. */
export function timeZoneOptions(): string[] {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [DEFAULT_TIME_ZONE]
  return [DEFAULT_TIME_ZONE, ...all.filter((z) => z !== DEFAULT_TIME_ZONE)]
}

export function isTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Milliseconds a time zone is ahead of UTC at a given instant (Lagos: +3 600 000). */
function zoneOffset(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - utcMs
}

/**
 * The instant at which the clocks in `tz` show `date` (YYYY-MM-DD) and `time` (HH:MM).
 * Returns null for impossible input. Organizers type the stadium's local time, not their own.
 */
export function localToUtc(date: string, time: string, tz: string): Date | null {
  if (!DATE.test(date) || !TIME.test(time) || !isTimeZone(tz)) return null
  const [y = 0, m = 0, d = 0] = date.split('-').map(Number)
  const [h = 0, mi = 0] = time.split(':').map(Number)
  const wall = Date.UTC(y, m - 1, d, h, mi)
  const check = new Date(wall)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null
  // Two passes settle the offset across a daylight-saving change.
  let utc = wall - zoneOffset(wall, tz)
  const second = wall - zoneOffset(utc, tz)
  if (second !== utc) utc = second
  return new Date(utc)
}

/** Back from an instant to the date and time fields shown in `tz`. */
export function utcToLocal(iso: string, tz: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

/** Fri 6 Mar 2027, in the competition's own time zone. */
export function formatCompetitionDay(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: tz }).format(
    new Date(iso),
  )
}

/** 09:00, in the competition's own time zone. */
export function formatCompetitionTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).format(new Date(iso))
}

/** "March 2027": the heading competitions are grouped under. */
export function formatMonth(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: tz }).format(new Date(iso))
}

/** Day of the month and short weekday, for the date block in lists. */
export function dayParts(iso: string, tz: string): { day: string; weekday: string } {
  const d = new Date(iso)
  return {
    day: new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: tz }).format(d),
    weekday: new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: tz }).format(d),
  }
}

export type CompetitionInput = {
  profile: string
  /** "indoor" or "outdoor", for track and field. */
  setting: string
  name: string
  searchNames: string
  level: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  closeDate: string
  closeTime: string
  registrationOpen: string
  timezone: string
  venue: string
  streetAddress: string
  postalCode: string
  city: string
  region: string
  country: string
  about: string
  contactEmail: string
  contactPhone: string
  streamUrl: string
  sponsorName: string
  sponsorUrl: string
  sponsorAbout: string
  sponsorEmail: string
  sponsorPhone: string
  sponsorFacebook: string
  sponsorX: string
  sponsorInstagram: string
  sponsorLinkedin: string
  hideScratched: string
  ageCounted: string
  ageDate: string
}

export type CompetitionRow = {
  profile: CompetitionProfile
  indoor: boolean
  name: string
  search_names: string | null
  level: CompetitionLevel
  starts_at: string
  ends_at: string
  entries_close_at: string | null
  registration_open: boolean
  timezone: string
  venue_name: string | null
  street_address: string | null
  postal_code: string | null
  city: string | null
  region: string | null
  country_code: string
  about: string | null
  contact_email: string | null
  contact_phone: string | null
  stream_url: string | null
  sponsor_name: string | null
  sponsor_url: string | null
  sponsor_about: string | null
  sponsor_email: string | null
  sponsor_phone: string | null
  sponsor_facebook: string | null
  sponsor_x: string | null
  sponsor_instagram: string | null
  sponsor_linkedin: string | null
  hide_scratched: boolean
  age_counted: string
  age_date: string | null
}

/** The columns behind CompetitionInput, for a select. */
export const COMPETITION_COLUMNS =
  'profile, indoor, name, search_names, level, starts_at, ends_at, entries_close_at, registration_open, timezone, venue_name, street_address, postal_code, city, region, country_code, about, contact_email, contact_phone, stream_url, sponsor_name, sponsor_url, sponsor_about, sponsor_email, sponsor_phone, sponsor_facebook, sponsor_x, sponsor_instagram, sponsor_linkedin, hide_scratched, age_counted, age_date' as const

/** A saved competition as the form fields that edit it, with its times on the venue's clock. */
export function competitionInput(c: CompetitionRow): CompetitionInput {
  const start = utcToLocal(c.starts_at, c.timezone)
  const end = utcToLocal(c.ends_at, c.timezone)
  const close = c.entries_close_at ? utcToLocal(c.entries_close_at, c.timezone) : null
  return {
    profile: c.profile,
    setting: c.indoor ? 'indoor' : 'outdoor',
    name: c.name,
    searchNames: c.search_names ?? '',
    level: c.level,
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    closeDate: close?.date ?? '',
    closeTime: close?.time ?? '23:59',
    registrationOpen: c.registration_open ? 'on' : '',
    timezone: c.timezone,
    venue: c.venue_name ?? '',
    streetAddress: c.street_address ?? '',
    postalCode: c.postal_code ?? '',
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
  }
}

const TIMES = ['starts_at', 'ends_at', 'entries_close_at']

/** The columns of `after` that differ from what is saved; times count as equal when they are the same minute. */
export function changedColumns(before: CompetitionRow, after: CompetitionRow): Partial<CompetitionRow> {
  const minute = (v: unknown) => (typeof v === 'string' ? Math.floor(Date.parse(v) / 60_000) : v)
  return Object.fromEntries(
    Object.entries(after).filter(([column, value]) => {
      const old = before[column as keyof CompetitionRow]
      return TIMES.includes(column) ? minute(old) !== minute(value) : old !== value
    }),
  )
}

export const SPONSOR_NAME_MAX = 120
export const SPONSOR_ABOUT_MAX = 2000
/** Each social link must be an https address on its own platform (the database checks the same). */
export const SPONSOR_SOCIALS = [
  { field: 'sponsorFacebook', column: 'sponsor_facebook', label: 'Facebook', pattern: /^https:\/\/([a-z0-9-]+\.)?(facebook\.com|fb\.com)\/\S+$/i, example: 'https://www.facebook.com/yourpage' },
  { field: 'sponsorX', column: 'sponsor_x', label: 'X (Twitter)', pattern: /^https:\/\/(www\.)?(x\.com|twitter\.com)\/\S+$/i, example: 'https://x.com/yourname' },
  { field: 'sponsorInstagram', column: 'sponsor_instagram', label: 'Instagram', pattern: /^https:\/\/(www\.)?instagram\.com\/\S+$/i, example: 'https://www.instagram.com/yourname' },
  { field: 'sponsorLinkedin', column: 'sponsor_linkedin', label: 'LinkedIn', pattern: /^https:\/\/([a-z0-9-]+\.)?linkedin\.com\/\S+$/i, example: 'https://www.linkedin.com/company/yourcompany' },
] as const
/** Matches the database check: https only, no spaces, at most 300 characters. */
const HTTPS_URL = /^https:\/\/\S{1,292}$/

/** Checks every field; returns either errors keyed by field name or the row to write. */
export function validateCompetition(
  input: CompetitionInput,
): { ok: false; fieldErrors: Partial<Record<keyof CompetitionInput, string>> } | { ok: true; row: CompetitionRow } {
  const e: Partial<Record<keyof CompetitionInput, string>> = {}

  // One name per line, without blank lines.
  const searchNames = input.searchNames
    .split(/\r?\n/)
    .map((n) => n.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

  if (!isProfile(input.profile)) e.profile = 'Choose what kind of competition it is.'
  if (input.name.length < COMPETITION_NAME_MIN) e.name = 'Enter the competition’s name.'
  else if (input.name.length > COMPETITION_NAME_MAX) e.name = `Use at most ${COMPETITION_NAME_MAX} characters.`
  if (!isLevel(input.level)) e.level = 'Choose the level.'
  if (!isTimeZone(input.timezone)) e.timezone = 'Choose a time zone.'

  const tz = isTimeZone(input.timezone) ? input.timezone : DEFAULT_TIME_ZONE
  const starts = localToUtc(input.startDate, input.startTime, tz)
  const ends = localToUtc(input.endDate || input.startDate, input.endTime, tz)
  if (!starts) e.startDate = 'Enter the first day and the time things start.'
  if (!ends) e.endDate = 'Enter the last day and the time things finish.'
  if (starts && ends && ends < starts) e.endDate = 'The competition must finish after it starts.'
  // Empty: registration stays open until the competition starts.
  const closes = input.closeDate ? localToUtc(input.closeDate, input.closeTime || '23:59', tz) : null
  if (input.closeDate && !closes) e.closeDate = 'Enter the day and time registration closes.'
  else if (closes && starts && closes > starts) e.closeDate = 'Registration must close before the competition starts.'

  if (input.venue.length > VENUE_MAX) e.venue = `Use at most ${VENUE_MAX} characters.`
  if (searchNames.length > SEARCH_NAMES_MAX) e.searchNames = `Use at most ${SEARCH_NAMES_MAX} characters.`
  if (input.streetAddress.length > STREET_MAX) e.streetAddress = `Use at most ${STREET_MAX} characters.`
  if (input.postalCode.length > POSTAL_CODE_MAX) e.postalCode = `Use at most ${POSTAL_CODE_MAX} characters.`
  if (input.city.length > CITY_MAX) e.city = `Use at most ${CITY_MAX} characters.`
  if (input.region.length > REGION_MAX) e.region = `Use at most ${REGION_MAX} characters.`
  if (!COUNTRY_CODE_SET.has(input.country)) e.country = 'Choose a country.'
  if (input.about.length > ABOUT_MAX) e.about = `Use at most ${ABOUT_MAX} characters.`
  if (input.contactEmail && (input.contactEmail.length > 254 || !EMAIL.test(input.contactEmail))) {
    e.contactEmail = 'Enter a valid email address, like results@example.com.'
  }
  if (input.contactPhone && !PHONE.test(input.contactPhone)) {
    e.contactPhone = 'Enter a phone number with digits only, for example +234 803 000 0000.'
  }

  if (input.streamUrl && !HTTPS_URL.test(input.streamUrl)) e.streamUrl = 'Enter the full address, starting with https://.'
  if (input.sponsorName.length > SPONSOR_NAME_MAX) e.sponsorName = `Use at most ${SPONSOR_NAME_MAX} characters.`
  if (input.sponsorUrl && !HTTPS_URL.test(input.sponsorUrl)) e.sponsorUrl = 'Enter the full address, starting with https://.'
  if (input.sponsorAbout.length > SPONSOR_ABOUT_MAX) e.sponsorAbout = `Use at most ${SPONSOR_ABOUT_MAX} characters.`
  if (input.sponsorEmail && (input.sponsorEmail.length > 254 || !EMAIL.test(input.sponsorEmail))) {
    e.sponsorEmail = 'Enter a valid email address, like hello@example.com.'
  }
  if (input.sponsorPhone && !PHONE.test(input.sponsorPhone)) {
    e.sponsorPhone = 'Enter a phone number with digits only, for example +234 803 000 0000.'
  }
  for (const s of SPONSOR_SOCIALS) {
    const v = input[s.field]
    if (v && (v.length > 300 || !s.pattern.test(v))) e[s.field] = `Paste the full ${s.label} link, like ${s.example}.`
  }
  // Older forms send nothing: keep World Athletics' 31 December.
  const ageCounted = input.ageCounted || 'year_end'
  if (!['year_end', 'first_day', 'date'].includes(ageCounted)) e.ageCounted = 'Choose how ages are counted.'
  if (ageCounted === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(input.ageDate)) e.ageDate = 'Enter the date ages are counted on.'

  if (Object.keys(e).length > 0 || !starts || !ends || !isProfile(input.profile) || !isLevel(input.level)) {
    return { ok: false, fieldErrors: e }
  }
  return {
    ok: true,
    row: {
      profile: input.profile,
      indoor: input.profile === 'track_and_field' && input.setting === 'indoor',
      name: input.name,
      search_names: searchNames || null,
      level: input.level,
      starts_at: starts.toISOString(),
      ends_at: ends.toISOString(),
      entries_close_at: closes ? closes.toISOString() : null,
      registration_open: input.registrationOpen === 'on',
      timezone: tz,
      venue_name: input.venue || null,
      street_address: input.streetAddress || null,
      postal_code: input.postalCode || null,
      city: input.city || null,
      region: input.region || null,
      country_code: input.country,
      about: input.about || null,
      contact_email: input.contactEmail || null,
      contact_phone: input.contactPhone || null,
      stream_url: input.streamUrl || null,
      sponsor_name: input.sponsorName || null,
      sponsor_url: input.sponsorUrl || null,
      sponsor_about: input.sponsorAbout || null,
      sponsor_email: input.sponsorEmail || null,
      sponsor_phone: input.sponsorPhone || null,
      sponsor_facebook: input.sponsorFacebook || null,
      sponsor_x: input.sponsorX || null,
      sponsor_instagram: input.sponsorInstagram || null,
      sponsor_linkedin: input.sponsorLinkedin || null,
      hide_scratched: input.hideScratched === 'on',
      age_counted: ageCounted,
      age_date: ageCounted === 'date' ? input.ageDate : null,
    },
  }
}

/**
 * Whether athletes and coaches can ask to enter: the meet is public, the organizer has registration switched on, and
 * it is before the deadline, or the start when there is none. The database refuses the same (register_for_events and
 * the guard on registrations). `closedText` says why not, or is null while open.
 */
export function registrationWindow(c: { status: string; registration_open: boolean; entries_close_at: string | null; starts_at: string }, now = new Date()) {
  const closesAt = c.entries_close_at ?? c.starts_at
  const closedText =
    c.status === 'cancelled'
      ? 'This competition was cancelled.'
      : !c.registration_open
        ? 'Registration is switched off for this competition. Ask the organizer if you would like to enter.'
        : now >= new Date(closesAt)
          ? 'Registration has closed.'
          : null
  return { closesAt, open: c.status === 'published' && closedText === null, closedText }
}

/** "Lagos time": how a competition's time zone is named next to its times. */
export function zoneName(tz: string): string {
  const city = tz.split('/').pop()?.replaceAll('_', ' ') ?? tz
  return `${city} time`
}
