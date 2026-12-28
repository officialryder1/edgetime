'use server'

// Entries and bib numbers of a competition. RLS allows these only to the competition's managers
// (org admins, competition managers, platform admins); the database also checks each entry's eligibility.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { listName, BIB_MAX, ENTRY_ERRORS, RELAY_LEGS, TEAM_NAME_MAX, parseEntryMark, tidy, validateAthlete, validateClub } from '@/lib/athletes'
import { clubKey, UNATTACHED } from '@/lib/clubs'
import { CITY_MAX } from '@/lib/competitions'
import type { PickerAthlete } from '@/lib/entry-picker'
import { createClient } from '@/lib/supabase/server'

const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
}

/** The guard trigger raises a short code as the message; turn it into words. */
function entryError(message: string | undefined): string {
  return (message && ENTRY_ERRORS[message]) ?? NOT_ALLOWED
}

function entriesPath(competitionId: string, eventId: string) {
  return `/competitions/${competitionId}/entries${UUID.test(eventId) ? `?event=${eventId}` : ''}`
}

// ---------------------------------------------------------------- entries

/** Everyone registered on EdgeTime whose name or club matches, in the chosen club and country if any, and who can enter this event; null when it failed. */
export async function searchAthletes(eventId: string, search: string, club: string, country: string): Promise<PickerAthlete[] | null> {
  if (!UUID.test(eventId) || typeof search !== 'string' || typeof club !== 'string' || typeof country !== 'string') return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('search_athletes', { p_event: eventId, p_search: search.slice(0, 80), p_club: club.slice(0, 200), p_country: country.slice(0, 2) })
  if (error) return null
  return data.map((a) => ({
    value: a.value,
    name: listName(a.first_name, a.last_name),
    sortName: `${a.last_name} ${a.first_name}`,
    sex: a.sex,
    club: a.club,
    born: a.birth_year,
    countryCode: a.country_code,
    group: 'edgetime',
  }))
}

/** Enters the ticked athletes: ids of the organization's athletes, managed:<id> or account:<id> for others on EdgeTime. */
export async function addEntries(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'competition_event_id')
  const ticked = [...new Set(form.getAll('athlete').filter((v): v is string => typeof v === 'string'))]
  const withPrefix = (prefix: string) => ticked.flatMap((v) => (v.startsWith(prefix) && UUID.test(v.slice(prefix.length)) ? [v.slice(prefix.length)] : []))
  const people = { p_athletes: withPrefix(''), p_managed: withPrefix('managed:'), p_accounts: withPrefix('account:') }
  if (!UUID.test(competitionId) || !UUID.test(eventId)) return { status: 'error', message: NOT_ALLOWED }
  if (Object.values(people).every((ids) => ids.length === 0)) return { status: 'error', fieldErrors: { athlete: 'Tick at least one athlete.' } }

  const supabase = await createClient()
  const { data: added, error } = await supabase.rpc('enter_athletes', { p_event: eventId, ...people })
  if (error?.code === '23505') return { status: 'error', message: 'One of those athletes is already entered. Nothing was added.' }
  if (error) return { status: 'error', message: `${entryError(error.message)} Nothing was added.` }

  refresh(competitionId)
  return { status: 'success', message: `Entered ${added} ${added === 1 ? 'athlete' : 'athletes'}.` }
}

/** Creates an athlete on the organization's list and enters them in the event. Without an event it only registers them. */
export async function createEntrant(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'competition_event_id')
  const values = Object.fromEntries(['firstName', 'lastName', 'sex', 'dateOfBirth', 'countryCode', 'club'].map((k) => [k, text(form, k)])) as Record<
    'firstName' | 'lastName' | 'sex' | 'dateOfBirth' | 'countryCode' | 'club',
    string
  >
  if (!UUID.test(competitionId) || (eventId && !UUID.test(eventId))) return { status: 'error', message: NOT_ALLOWED, values }
  const club = tidy(values.club)
  const unattached = clubKey(club) === clubKey(UNATTACHED)
  const supabase = await createClient()
  let clubProblem = club ? undefined : 'Pick their club, or choose Unattached.'
  if (club && !unattached) {
    const { data, error } = await supabase.from('club_directory').select('id').eq('name', club).maybeSingle()
    if (error) return { status: 'error', message: 'The club could not be checked. Nobody was added. Try again.', values }
    if (!data) clubProblem = 'This club is not on the list. Pick one from the list, or create it there.'
  }
  const checked = validateAthlete({ ...values, clubId: '' }, new Date().toISOString().slice(0, 10))
  if (!checked.ok || clubProblem) {
    return { status: 'error', fieldErrors: { ...(checked.ok ? {} : checked.fieldErrors), club: clubProblem }, values }
  }

  const { row } = checked
  const person = {
    p_first: row.first_name,
    p_last: row.last_name,
    p_sex: row.sex,
    p_born: values.dateOfBirth,
    p_country: row.country_code ?? undefined,
    p_club: unattached ? undefined : club,
  }
  const { error } = eventId
    ? await supabase.rpc('create_entrant', { p_event: eventId, ...person })
    : await supabase.rpc('register_athlete', { p_competition: competitionId, ...person })
  if (error?.message === 'outside_age_group') return { status: 'error', fieldErrors: { dateOfBirth: ENTRY_ERRORS.outside_age_group }, values }
  if (error) return { status: 'error', message: `${entryError(error.message)} Nobody was added.`, values }

  refresh(competitionId)
  if (!eventId) {
    // The country and club stay for the next athlete: organizers usually register a club's squad in one go.
    return {
      status: 'success',
      message: `${listName(row.first_name, row.last_name)} is registered. To enter them, open their event and tick their name.`,
      values: { countryCode: values.countryCode, club: values.club },
    }
  }
  return { status: 'success', message: `${listName(row.first_name, row.last_name)} is created, entered in this event and saved to your athlete list.` }
}

/** Creates a club from the create-athlete form. `values.name` is its name on the shared list, also when it was there already. */
export async function createClub(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const values = { name: text(form, 'name'), shortName: text(form, 'shortName'), country: text(form, 'country'), city: tidy(text(form, 'city')) }
  if (!UUID.test(competitionId)) return { status: 'error', message: NOT_ALLOWED, values }
  const checked = validateClub(values.name, values.shortName)
  const fieldErrors = {
    ...(checked.ok ? {} : checked.fieldErrors),
    ...(!/^[A-Z]{2}$/.test(values.country) && { country: 'Choose the country.' }),
    ...(values.city.length > CITY_MAX && { city: `Use at most ${CITY_MAX} characters.` }),
  }
  if (!checked.ok || Object.keys(fieldErrors).length) return { status: 'error', fieldErrors, values }

  const supabase = await createClient()
  const { data: name, error } = await supabase.rpc('create_club', {
    p_competition: competitionId,
    p_name: checked.name,
    p_country: values.country,
    p_short: checked.shortName ?? undefined,
    p_city: values.city || undefined,
  })
  if (error?.message === 'unattached_is_no_club') return { status: 'error', fieldErrors: { name: 'Unattached means no club. Choose it from the list instead.' }, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }
  refresh(competitionId)
  return { status: 'success', values: { name } }
}

/** Enters a relay team by name; its runners are added next (saveRelayTeam). */
export async function addRelayTeam(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'competition_event_id')
  const name = text(form, 'team_name').replace(/\s+/g, ' ')
  if (!UUID.test(competitionId) || !UUID.test(eventId)) return { status: 'error', message: NOT_ALLOWED }
  if (!name) return { status: 'error', fieldErrors: { team_name: 'Give the team a name, for example Kings College A.' } }
  if (name.length > TEAM_NAME_MAX) return { status: 'error', fieldErrors: { team_name: `Use at most ${TEAM_NAME_MAX} characters.` }, values: { team_name: name } }

  const supabase = await createClient()
  const { error } = await supabase.from('entries').insert({ competition_id: competitionId, competition_event_id: eventId, team_name: name })
  if (error?.code === '23505') return { status: 'error', fieldErrors: { team_name: 'A team with that name is already in this relay.' }, values: { team_name: name } }
  if (error) return { status: 'error', message: entryError(error.message), values: { team_name: name } }
  refresh(competitionId)
  return { status: 'success', message: `${name} entered. Pick its runners below.` }
}

/** Saves a team's runners: legs 1 to 4 in running order, then up to two reserves. Empty legs stay empty. */
export async function saveRelayTeam(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  const legs = RELAY_LEGS.map((_, i) => text(form, `leg${i + 1}`))
  const values = Object.fromEntries(legs.map((v, i) => [`leg${i + 1}`, v]))
  if (!UUID.test(id) || !UUID.test(competitionId) || legs.some((v) => v && !UUID.test(v))) return { status: 'error', message: NOT_ALLOWED, values }
  const chosen = legs.filter(Boolean)
  if (new Set(chosen).size !== chosen.length) return { status: 'error', message: 'Each athlete can only be picked once.', values }

  const supabase = await createClient()
  // Nulls keep each runner on their leg; the database checks sex, age group and other teams.
  const { error } = await supabase.rpc('save_relay_members', { p_entry: id, p_athletes: legs.map((v) => v || null) as string[] })
  if (error) return { status: 'error', message: entryError(error.message), values }
  refresh(competitionId)
  return { status: 'success', message: 'Team saved.', values }
}

/** Saves one entry's seed mark (empty clears it). */
export async function updateEntryMark(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  const raw = text(form, 'mark')
  if (!UUID.test(id) || !UUID.test(competitionId)) return { status: 'error', message: NOT_ALLOWED, values: { mark: raw } }
  const mark = parseEntryMark(raw)
  if (mark === undefined) {
    return { status: 'error', fieldErrors: { mark: 'Write it like 10.45, 1:52.30 or 7.82.' }, values: { mark: raw } }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.from('entries').update({ entry_mark: mark }).eq('id', id).select('id')
  if (error || !data?.length) return { status: 'error', message: NOT_ALLOWED, values: { mark: raw } }
  refresh(competitionId)
  return { status: 'success', message: 'Saved', values: { mark: mark ?? '' } }
}

export async function setEntryStatus(form: FormData) {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'competition_event_id')
  const status = text(form, 'status')
  if (!UUID.test(id) || !UUID.test(competitionId) || (status !== 'entered' && status !== 'scratched')) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase.from('entries').update({ status }).eq('id', id).select('id')
  const back = entriesPath(competitionId, eventId)
  const sep = back.includes('?') ? '&' : '?'
  if (error || !data?.length) redirect(`${back}${sep}notice=not-allowed`)
  refresh(competitionId)
  redirect(`${back}${sep}notice=${status === 'scratched' ? 'scratched' : 'restored'}`)
}

export async function removeEntry(form: FormData) {
  const id = text(form, 'id')
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'competition_event_id')
  if (!UUID.test(id) || !UUID.test(competitionId)) redirect('/account')

  const supabase = await createClient()
  const { data, error } = await supabase.from('entries').delete().eq('id', id).select('id')
  const back = entriesPath(competitionId, eventId)
  const sep = back.includes('?') ? '&' : '?'
  if (error || !data?.length) redirect(`${back}${sep}notice=not-allowed`)
  refresh(competitionId)
  redirect(`${back}${sep}notice=entry-removed`)
}

// ---------------------------------------------------------------- bibs

export async function allocateBibs(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const start = text(form, 'start')
  const order = text(form, 'order')
  const ageGroup = text(form, 'age_group')
  const values = { start, order, age_group: ageGroup }
  if (!UUID.test(competitionId)) return { status: 'error', message: NOT_ALLOWED, values }
  if (!/^\d{1,5}$/.test(start) || Number(start) < 1 || Number(start) > BIB_MAX) {
    return { status: 'error', fieldErrors: { start: `Use a whole number from 1 to ${BIB_MAX}.` }, values }
  }
  if (order !== 'name' && order !== 'club') return { status: 'error', fieldErrors: { order: 'Choose an order.' }, values }
  if (ageGroup && !UUID.test(ageGroup)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('allocate_bibs', { p_competition: competitionId, p_start: Number(start), p_order: order, p_age_group: ageGroup || undefined })
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  refresh(competitionId)
  const n = data ?? 0
  return {
    status: 'success',
    message: n === 0 ? (ageGroup ? 'Everyone in that age group already has a bib number.' : 'Everyone entered already has a bib number.') : `Gave bib numbers to ${n} ${n === 1 ? 'athlete' : 'athletes'}.`,
    values,
  }
}

/** Sets or clears one athlete's bib. */
export async function setBib(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const athleteId = text(form, 'athlete_id')
  const raw = text(form, 'number')
  const values = { number: raw }
  if (!UUID.test(competitionId) || !UUID.test(athleteId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  if (raw === '') {
    const { error } = await supabase.from('bibs').delete().eq('competition_id', competitionId).eq('athlete_id', athleteId)
    if (error) return { status: 'error', message: NOT_ALLOWED, values }
    refresh(competitionId)
    return { status: 'success', message: 'Cleared', values }
  }
  if (!/^\d{1,5}$/.test(raw) || Number(raw) < 1 || Number(raw) > BIB_MAX) {
    return { status: 'error', fieldErrors: { number: `1 to ${BIB_MAX}` }, values }
  }

  const number = Number(raw)
  const { data: updated, error: updateError } = await supabase
    .from('bibs')
    .update({ number })
    .eq('competition_id', competitionId)
    .eq('athlete_id', athleteId)
    .select('number')
  let error = updateError
  if (!error && !updated?.length) {
    ;({ error } = await supabase.from('bibs').insert({ competition_id: competitionId, athlete_id: athleteId, number }))
  }
  if (error?.code === '23505') return { status: 'error', fieldErrors: { number: `${number} is taken` }, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }

  refresh(competitionId)
  return { status: 'success', message: 'Saved', values: { number: String(number) } }
}

export async function clearBibs(form: FormData) {
  const competitionId = text(form, 'competition_id')
  if (!UUID.test(competitionId)) redirect('/account')
  const supabase = await createClient()
  const { error } = await supabase.from('bibs').delete().eq('competition_id', competitionId)
  if (error) redirect(`/competitions/${competitionId}/participants?notice=not-allowed`)
  refresh(competitionId)
  redirect(`/competitions/${competitionId}/participants?notice=bibs-cleared`)
}
