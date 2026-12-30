// Turns raw audit_log rows into sentences a person can read ("Verified Lagos Athletics Club").
import { RACE_LABELS } from '@/lib/hurdles'
import { listName } from '@/lib/athletes'
import type { Json, Tables } from '@/lib/supabase/database.types'
import { ROUND_LABEL, type RoundKind, TIMINGS } from '@/lib/events'
import { formatDate, formatTime } from '@/lib/format'
import { countryName, ORG_KIND_LABEL, ROLE_LABELS, type AppRole, type OrgKind } from '@/lib/orgs'

export type AuditRow = Pick<Tables<'audit_log'>, 'id' | 'occurred_at' | 'actor_id' | 'action' | 'table_name' | 'row_id' | 'old_data' | 'new_data'>

export type Lookup = {
  person: (id: string | null | undefined) => string
  org: (id: string | null | undefined) => string
}

export const AUDIT_FILTERS = [
  { value: '', label: 'Everything', table: null },
  { value: 'organizations', label: 'Organizations', table: 'public.organizations' },
  { value: 'roles', label: 'Roles', table: 'public.role_assignments' },
  { value: 'invitations', label: 'Invitations', table: 'public.invitations' },
  { value: 'profiles', label: 'Accounts', table: 'public.profiles' },
  { value: 'corrections', label: 'Athlete details', table: 'public.athlete_profiles' },
  { value: 'coached', label: 'Coached athletes', table: 'public.managed_athletes' },
  { value: 'members', label: 'Club members', table: 'public.club_members' },
  { value: 'competitions', label: 'Competitions', table: 'public.competitions' },
  { value: 'events', label: 'Events', table: 'public.competition_events' },
  { value: 'rounds', label: 'Schedule', table: 'public.event_rounds' },
  { value: 'athletes', label: 'Athletes', table: 'public.athletes' },
  { value: 'entries', label: 'Entries', table: 'public.entries' },
  { value: 'start-lists', label: 'Start lists', table: 'public.heat_assignments' },
  { value: 'results', label: 'Results', table: 'public.result_revisions' },
  { value: 'approvals', label: 'Result approvals', table: 'public.heat_approvals' },
] as const

type Rec = Record<string, Json | undefined>
const rec = (j: Json | null): Rec => (j && typeof j === 'object' && !Array.isArray(j) ? (j as Rec) : {})
const str = (v: Json | undefined): string | null => (typeof v === 'string' ? v : null)

// Fields that change on every write and say nothing to a reader, or (token_hash) should not be shown.
const NOISE = new Set(['updated_at', 'token_hash', 'directory_id'])

/** Plain-language names for database columns shown in entry details. */
const FIELD_LABELS: Record<string, string> = {
  id: 'Record ID',
  name: 'Name',
  slug: 'Web address',
  kind: 'Type',
  country_code: 'Country',
  region: 'State or region',
  verified_at: 'Verified',
  created_by: 'Registered by',
  created_at: 'Created',
  full_name: 'Full name',
  phone: 'Phone',
  role: 'Role',
  user_id: 'Person',
  organization_id: 'Organization',
  competition_id: 'Competition',
  granted_by: 'Granted by',
  email: 'Email',
  invited_by: 'Invited by',
  expires_at: 'Expires',
  accepted_at: 'Accepted',
  accepted_by: 'Accepted by',
  revoked_at: 'Cancelled',
  status: 'Status',
  starts_at: 'Starts',
  ends_at: 'Finishes',
  timezone: 'Time zone',
  venue_name: 'Venue',
  registration_open: 'Registration',
  street_address: 'Street address',
  search_names: 'Other names for search',
  published_at: 'Published',
  event_code: 'Event',
  hurdle_cm: 'Hurdle height (cm)',
  implement_g: 'Throwing weight (g)',
  race_label: 'Marathon label',
  entries_open: 'Taking requests',
  max_entries: 'Maximum entries',
  entry_standard: 'Entry standard',
  ask_pb: 'Ask for personal best',
  ask_sb: 'Ask for season best',
  ask_seed: 'Ask for seed mark',
  accept_automatically: 'Accept by itself',
  limit_by: 'Limit entries by',
  sex: 'For',
  age_group_id: 'Age group',
  timing: 'Timing',
  advance_by_place: 'Q (by place)',
  advance_by_time: 'q (by time)',
  first_name: 'First name',
  last_name: 'Last name',
  date_of_birth: 'Date of birth',
  club: 'Club or school',
  club_id: 'Club',
  short_name: 'Short name',
  entry_mark: 'Entry mark',
  initial_pb: 'Personal best',
  initial_sb: 'Season best',
  start_note: 'Start list note',
  position: 'Lane or order',
  lanes: 'Lanes',
  wind: 'Wind',
  mark: 'Result',
  reason: 'Reason',
  revoke_reason: 'Reason withdrawn',
  two_person_approval: 'Two-person approval',
  number: 'Bib',
  managed_athlete_id: 'Coached athlete',
  decided_by: 'Decided by',
  decided_at: 'Decided',
}

const PERSON_FIELDS = new Set(['user_id', 'created_by', 'granted_by', 'invited_by', 'accepted_by', 'approved_by', 'revoked_by', 'decided_by'])
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

/** A stored value as a person would say it: names instead of ids, dates instead of ISO strings. */
export function displayValue(field: string, value: Json | undefined, look: Lookup): string {
  if (value === null || value === undefined || value === '') return 'empty'
  if (typeof value !== 'string') return JSON.stringify(value)
  if (PERSON_FIELDS.has(field)) return look.person(value)
  if (field === 'organization_id') return look.org(value)
  if (field === 'role') return ROLE_LABELS[value as AppRole] ?? value
  if (field === 'kind') return ORG_KIND_LABEL[value as OrgKind] ?? ROUND_LABEL[value as RoundKind] ?? value
  if (field === 'timing') return TIMINGS.find((t) => t.value === value)?.label ?? value
  if (field === 'race_label') return RACE_LABELS.find((l) => l.value === value)?.name ?? value
  if (field === 'country_code') return countryName(value)
  if (ISO_TIME.test(value)) return `${formatDate(value)}, ${formatTime(value)}`
  return value
}

/** Fields that differ between old and new, for UPDATE entries. */
export function changedFields(row: AuditRow, look: Lookup): { field: string; from: string; to: string }[] {
  const before = rec(row.old_data)
  const after = rec(row.new_data)
  return Object.keys(after)
    .filter((k) => !NOISE.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => ({ field: fieldLabel(k), from: displayValue(k, before[k], look), to: displayValue(k, after[k], look) }))
}

/** The record's fields, for INSERT and DELETE entries. */
export function recordFields(row: AuditRow, look: Lookup): { field: string; value: string }[] {
  const data = rec(row.action === 'DELETE' ? row.old_data : row.new_data)
  return Object.keys(data)
    .filter((k) => !NOISE.has(k) && data[k] !== null && data[k] !== '')
    .map((k) => ({ field: fieldLabel(k), value: displayValue(k, data[k], look) }))
}

export function describe(row: AuditRow, look: Lookup): string {
  const data = rec(row.action === 'DELETE' ? row.old_data : row.new_data)
  const before = rec(row.old_data)

  switch (row.table_name) {
    case 'public.organizations': {
      const name = str(data.name) ?? 'an organization'
      if (row.action === 'INSERT') return `Registered ${name}`
      if (row.action === 'DELETE') return `Deleted ${name}`
      const wasVerified = Boolean(before.verified_at)
      const isVerified = Boolean(data.verified_at)
      if (!wasVerified && isVerified) return `Verified ${name}`
      if (wasVerified && !isVerified) return `Removed verification from ${name}`
      return `Edited ${name}`
    }
    case 'public.role_assignments': {
      const role = ROLE_LABELS[str(data.role) as AppRole] ?? 'a role'
      const who = look.person(str(data.user_id))
      const where = str(data.organization_id) ? ` at ${look.org(str(data.organization_id))}` : ''
      if (row.action === 'INSERT') return `Granted ${role} to ${who}${where}`
      if (row.action === 'DELETE') return `Removed ${role} from ${who}${where}`
      return `Changed a role of ${who}`
    }
    case 'public.profiles': {
      const who = look.person(row.row_id)
      if (row.action === 'INSERT') return `${who} created an account`
      if (row.action === 'DELETE') return `Account of ${who} was deleted`
      return row.actor_id === row.row_id ? `${who} updated their details` : `Updated the details of ${who}`
    }
    case 'public.athlete_profiles':
    case 'public.managed_athletes':
      return `Corrected the details of ${listName(str(data.first_name) ?? '', str(data.last_name) ?? '') || 'an athlete'}`
    case 'public.club_members': {
      const org = look.org(str(data.organization_id))
      const status = str(data.status)
      if (row.action === 'DELETE') return `Cleared an athlete’s place at ${org}`
      return status === 'accepted' ? `Accepted an athlete into ${org}` : status === 'declined' ? `Declined or removed an athlete at ${org}` : `Took an athlete out of ${org}`
    }
    case 'public.invitations': {
      const role = (ROLE_LABELS[str(data.role) as AppRole] ?? 'a role').toLowerCase()
      const email = str(data.email) ?? 'someone'
      const org = look.org(str(data.organization_id))
      if (row.action === 'INSERT') return `Invited ${email} to ${org} as ${role}`
      if (row.action === 'DELETE') return `Deleted the invitation for ${email} to ${org}`
      if (!before.accepted_at && data.accepted_at) return `${look.person(str(data.accepted_by))} accepted the invitation to ${org} as ${role}`
      if (!before.revoked_at && data.revoked_at) return `Cancelled the invitation for ${email} to ${org}`
      return `Changed the invitation for ${email} to ${org}`
    }
    case 'public.competitions': {
      const name = str(data.name) ?? 'a competition'
      if (row.action === 'INSERT') return `Created the competition ${name}`
      if (row.action === 'DELETE') return `Deleted the draft competition ${name}`
      if (before.status !== data.status) {
        if (data.status === 'published') return `Published ${name}`
        if (data.status === 'cancelled') return `Cancelled ${name}`
        return `Moved ${name} back to draft`
      }
      return `Edited ${name}`
    }
    case 'public.competition_events': {
      const what = `${str(data.event_code) ?? 'an event'} (${str(data.sex) ?? ''})`
      if (row.action === 'INSERT') return `Added the event ${what}`
      if (row.action === 'DELETE') return `Removed the event ${what}`
      return `Changed the event ${what}`
    }
    case 'public.event_rounds': {
      if (data.kind === 'part') return `${row.action === 'INSERT' ? 'Added' : row.action === 'DELETE' ? 'Removed' : 'Changed the time or timing of'} event ${data.part} (${str(data.part_code)}) of a combined event`
      const kind = (ROUND_LABEL[data.kind as RoundKind] ?? 'round').toLowerCase()
      if (row.action === 'INSERT') return `Added a round: ${kind}`
      if (row.action === 'DELETE') return `Removed a round: ${kind}`
      return `Changed the time or rule of a round: ${kind}`
    }
    case 'public.age_groups': {
      const name = str(data.name) ?? 'an age group'
      if (row.action === 'INSERT') return `Added the age group ${name}`
      if (row.action === 'DELETE') return `Removed the age group ${name}`
      return `Changed the age group ${name}`
    }
    case 'public.athletes': {
      const name = listName(str(data.first_name) ?? '', str(data.last_name) ?? '') || 'an athlete'
      if (row.action === 'INSERT') return `Added the athlete ${name}`
      if (row.action === 'DELETE') return `Deleted the athlete ${name}`
      return `Edited the athlete ${name}`
    }
    case 'public.clubs': {
      const name = str(data.name) ?? 'a club'
      if (row.action === 'INSERT') return `Added the club ${name}`
      if (row.action === 'DELETE') return `Removed the club ${name}`
      return `Edited the club ${name}`
    }
    case 'public.entries': {
      if (row.action === 'INSERT') return 'Entered an athlete in an event'
      if (row.action === 'DELETE') return 'Removed an entry'
      if (before.status !== data.status) return data.status === 'scratched' ? 'Scratched an entry' : 'Restored a scratched entry'
      return 'Changed an entry mark'
    }
    case 'public.bibs': {
      const n = data.number === undefined || data.number === null ? '' : ` ${String(data.number)}`
      if (row.action === 'INSERT') return `Gave bib${n}`
      if (row.action === 'DELETE') return `Cleared bib${n}`
      return `Changed a bib to${n}`
    }
    case 'public.heats': {
      const n = data.number === undefined || data.number === null ? '' : ` ${String(data.number)}`
      if (row.action === 'INSERT') return `Set up heat${n}`
      if (row.action === 'DELETE') return `Removed heat${n}`
      if (before.wind !== data.wind) return `Set the wind of heat${n}`
      return `Changed heat${n}`
    }
    case 'public.heat_assignments': {
      const p = data.position === undefined || data.position === null ? '' : ` ${String(data.position)}`
      if (row.action === 'INSERT') return `Put an athlete on a start list, place${p}`
      if (row.action === 'DELETE') return 'Took an athlete off a start list'
      return `Moved an athlete on a start list to place${p}`
    }
    case 'public.result_revisions': {
      const status = str(data.status)
      if (!status) return 'Cleared a result'
      const what = status && status !== 'ok' ? ` (${status.toUpperCase()})` : ''
      return Number(data.revision_no) > 1 ? `Corrected a result${what}` : `Entered a result${what}`
    }
    case 'public.result_extras':
      if (before.reaction !== data.reaction && (row.action === 'UPDATE' || data.reaction !== null)) return 'Set a reaction time'
      return data.advance ? 'Chose by hand who goes through' : 'Let the results decide who goes through'
    case 'public.heat_approvals':
      return row.action === 'INSERT' ? 'Approved a heat’s results' : 'Withdrew the approval of a heat’s results'
    case 'public.heat_first_approvals':
      return row.action === 'INSERT' ? 'Gave a heat’s results the first approval' : 'Took back the first approval of a heat’s results'
    default:
      return `${row.action.toLowerCase()} on ${row.table_name}`
  }
}

/** Every user and organization id an entry mentions, so names can be fetched in one go. */
export function referencedIds(rows: AuditRow[]): { people: string[]; orgs: string[] } {
  const people = new Set<string>()
  const orgs = new Set<string>()
  for (const r of rows) {
    if (r.actor_id) people.add(r.actor_id)
    const data = rec(r.action === 'DELETE' ? r.old_data : r.new_data)
    if (r.table_name === 'public.profiles' && r.row_id) people.add(r.row_id)
    for (const f of PERSON_FIELDS) {
      const id = str(data[f])
      if (id) people.add(id)
    }
    const o = str(data.organization_id)
    if (o) orgs.add(o)
  }
  return { people: [...people], orgs: [...orgs] }
}
