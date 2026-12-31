// Labels and rules for organizations and roles, shared by pages, forms and server actions.
import type { Enums } from '@/lib/supabase/database.types'

export type OrgKind = Enums<'organization_kind'>
export type AppRole = Enums<'app_role'>

/** What a new organization can choose from, in the client's order. */
export const ORG_KINDS: { value: OrgKind; label: string; description: string }[] = [
  { value: 'school', label: 'School', description: 'School, university or college with an athletics team or sports day.' },
  { value: 'club', label: 'Club', description: 'Trains athletes and enters them in meets.' },
  { value: 'open_meet', label: 'Open meet', description: 'A meet any athlete can ask to enter.' },
  { value: 'state', label: 'State', description: 'State sports council or association that hosts state championships.' },
  { value: 'regional', label: 'Regional', description: 'Body that hosts meets for several states or a zone.' },
  { value: 'national', label: 'National', description: 'National federation or ministry that hosts national championships.' },
  { value: 'international', label: 'International', description: 'Body that hosts meets between countries.' },
  { value: 'private_organizer', label: 'Meet organizer', description: 'Company or individual that hosts meets or road races.' },
]

export const ORG_KIND_LABEL: Record<OrgKind, string> = {
  // No longer offered; organizations registered before keep them.
  university: 'University or college',
  sports_council: 'Sports council or ministry',
  federation: 'Federation or association',
  ...(Object.fromEntries(ORG_KINDS.map((k) => [k.value, k.label])) as Record<Exclude<OrgKind, 'university' | 'sports_council' | 'federation'>, string>),
}

export function isOrgKind(value: string): value is OrgKind {
  return ORG_KINDS.some((k) => k.value === value)
}

export const ROLE_LABELS: Record<AppRole, string> = {
  platform_admin: 'Platform admin',
  org_admin: 'Organization admin',
  club_manager: 'Club manager',
  school_manager: 'School manager',
  coach: 'Coach',
  competition_manager: 'Meet manager',
  integration_operator: 'Timing integration operator',
  results_official: 'Chief judge',
  referee: 'Referee',
  check_in_official: 'Call room referee',
  competition_viewer: 'Viewer', // no longer given out (20270320000000)
}

/** Roles an admin can grant inside an organization (the database enforces the same set). */
export const ORG_ROLES: AppRole[] = ['org_admin', 'club_manager', 'school_manager', 'coach']

export const ORG_NAME_MIN = 2
export const ORG_NAME_MAX = 200
export const REGION_MAX = 100

export function validateOrgName(name: string): string | undefined {
  if (name.length < ORG_NAME_MIN) return 'Enter the organization’s name.'
  if (name.length > ORG_NAME_MAX) return `Use at most ${ORG_NAME_MAX} characters.`
}

/**
 * Web-address name for an organization: lowercase letters, digits and single hyphens,
 * at most 60 characters so a suffix can be added if the name is taken.
 * Matches the organizations.slug check constraint.
 */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  return slug || 'organization'
}

/** Nigeria's 36 states and the Federal Capital Territory, for the region suggestions. */
export const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta',
  'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Federal Capital Territory', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano',
  'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau',
  'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
]

// ISO 3166-1 alpha-2 codes; names come from Intl so they stay correct without a second list.
const COUNTRY_CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(
    ' ',
  )

export const COUNTRY_CODE_SET = new Set(COUNTRY_CODES)

/** Countries sorted by English name, with Nigeria first because most organizers start there. */
export function countryOptions(): { code: string; name: string }[] {
  const names = new Intl.DisplayNames(['en'], { type: 'region' })
  const all = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code }))
  all.sort((a, b) => a.name.localeCompare(b.name))
  return [...all.filter((c) => c.code === 'NG'), ...all.filter((c) => c.code !== 'NG')]
}

export function countryName(code: string): string {
  return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
}
