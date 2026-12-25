// Labels and rules for organizations and roles, shared by pages, forms and server actions.
import type { Enums } from '@/lib/supabase/database.types'

export type OrgKind = Enums<'organization_kind'>
export type AppRole = Enums<'app_role'>

/** In the order an organizer is most likely to look for their own kind. */
export const ORG_KINDS: { value: OrgKind; label: string; description: string }[] = [
  { value: 'club', label: 'Athletics club', description: 'Trains athletes and enters them in meets.' },
  { value: 'school', label: 'School', description: 'Primary or secondary school with an athletics team or sports day.' },
  { value: 'university', label: 'University or college', description: 'Runs campus games or sends a team to inter-varsity meets.' },
  { value: 'sports_council', label: 'Sports council or ministry', description: 'Government body that hosts state or regional championships.' },
  { value: 'federation', label: 'Federation or association', description: 'Governing body that sanctions meets and keeps records.' },
  { value: 'private_organizer', label: 'Private organizer', description: 'Company or individual hosting an open meet or road race.' },
]

export const ORG_KIND_LABEL = Object.fromEntries(ORG_KINDS.map((k) => [k.value, k.label])) as Record<OrgKind, string>

export function isOrgKind(value: string): value is OrgKind {
  return ORG_KINDS.some((k) => k.value === value)
}

export const ROLE_LABELS: Record<AppRole, string> = {
  platform_admin: 'Platform admin',
  org_admin: 'Organization admin',
  club_manager: 'Club manager',
  school_manager: 'School manager',
  coach: 'Coach',
  competition_manager: 'Competition manager',
  integration_operator: 'Timing integration operator',
  results_official: 'Results official',
  referee: 'Referee',
  check_in_official: 'Check-in official',
  competition_viewer: 'Viewer',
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
