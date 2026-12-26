'use server'

// The Results page saves each box by itself. The database keeps every version, checks who may do what, and applies
// two-person approval (migrations 20261218000000_results, 20270203000000_clear_results). Each action answers with a
// message when something was not saved, and with nothing when it was. A finished heat is locked until it is reopened.
// Nothing here refreshes the page: saves queue up behind each other, so the table refreshes once, after the last one.
import { saveErrorMessage } from '@/lib/auth/form-state'
import { UUID } from '@/lib/auth/validation'
import { listName } from '@/lib/athletes'
import { MAX_ATTEMPTS, afterRetired, attemptText, failuresInARow, heightResult, readAttempt, readCell, readHeights, seriesResult, type Attempt, type FieldResult } from '@/lib/field'
import { isResultStatus, parseMark, parseReaction, parseWind, statusesFor, type ResultKind } from '@/lib/results'
import { createClient } from '@/lib/supabase/server'

export type Saved = { message?: string; reset?: boolean }

const RETIRED = 'They retired (r) before this one. Change that r first.'
const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition’s results.'
const LOCKED = 'This one is finished, so it is locked. Switch Finished off to correct it.'
export type ResultChange = { mark: string } | { status: string } | { note: string }
export type ExtraChange = { advance: string } | { reaction: string }

function refused(error: { message: string; code?: string }): Saved {
  return { message: error.message === 'reason_required' ? LOCKED : saveErrorMessage(error, NOT_ALLOWED) }
}

async function findHeat(competitionId: string, heatId: string) {
  if (!UUID.test(competitionId) || !UUID.test(heatId)) return null
  const supabase = await createClient()
  const { data: heat } = await supabase
    .from('heats')
    .select('id, wind, event_round_id, event_rounds(part_definition:event_definitions(result_type, category, wind_measured), competition_events(competition_id, event_definitions(result_type, category, wind_measured)))')
    .eq('id', heatId)
    .maybeSingle()
  const event = heat?.event_rounds?.competition_events
  // An event of a decathlon has its own kind of mark; the decathlon itself is in points.
  const def = heat?.event_rounds?.part_definition ?? event?.event_definitions
  if (!heat || !def || event?.competition_id !== competitionId) return null
  const kind = def.result_type as ResultKind
  return { supabase, heat, kind, windMeasured: def.wind_measured, byAttempts: (kind === 'distance' || kind === 'height') && def.category !== 'relay' }
}

type Found = NonNullable<Awaited<ReturnType<typeof findHeat>>>

async function currentResult({ supabase, heat }: Found, entryId: string) {
  const { data } = await supabase.from('current_results').select('status, mark, wind, note, tiebreak').eq('heat_id', heat.id).eq('entry_id', entryId).maybeSingle()
  return data
}

/** One athlete's mark, status or note. An empty mark, or status "ok" without a mark, clears the result. */
export async function saveResult(competitionId: string, heatId: string, entryId: string, change: ResultChange): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found || !UUID.test(entryId)) return { message: NOT_ALLOWED }
  const { supabase, heat, kind, byAttempts } = found
  const now = await currentResult(found, entryId)

  let row: { status: string | null; mark?: number | null; wind?: number | null; note?: string | null; tiebreak?: number[] | null }
  if ('mark' in change) {
    if (byAttempts) return { message: NOT_ALLOWED }
    const raw = String(change.mark).trim()
    if (raw) {
      const mark = parseMark(raw, kind)
      if (!mark.ok) return { message: mark.message }
      row = { status: 'ok', mark: mark.value, note: now?.note }
    } else {
      row = { status: null }
    }
  } else if ('note' in change) {
    if (!now) return { message: 'Enter a result first, then add the note.' }
    const note = String(change.note).replace(/\s+/g, ' ').trim()
    if (note.length > 100) return { message: 'Use at most 100 characters.' }
    row = { ...now, note }
  } else {
    const status = String(change.status)
    if (!isResultStatus(status) || !statusesFor(kind).includes(status)) return { message: NOT_ALLOWED }
    if (status !== 'ok') row = { status, note: now?.note }
    else if (!now || now.status === 'ok') return {}
    else row = byAttempts ? await fromAttempts(found, entryId, now.note) : { status: null }
  }

  const { error } = await supabase.rpc('save_heat_results', { p_heat: heat.id, p_wind: heat.wind!, p_results: [{ ...row, entry: entryId }], p_reason: '' })
  return error ? refused(error) : {}
}

/** The result the saved attempts give, for an athlete who goes back from DNS or DQ to competing. */
async function fromAttempts({ supabase, heat, kind }: Found, entryId: string, note: string | null) {
  const { data } = await supabase.from('field_attempts').select('attempt_no, height, outcome, mark, wind').eq('heat_id', heat.id).eq('entry_id', entryId)
  const rows = data ?? []
  const result =
    kind === 'height'
      ? heightResult(rows.map((r) => ({ height: r.height!, tries: r.outcome })))
      : seriesResult(rows.map((r) => ({ outcome: r.outcome as Attempt['outcome'], mark: r.mark, wind: r.wind })))
  return result ? { ...result, note } : { status: null }
}

export async function saveWind(competitionId: string, heatId: string, raw: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found) return { message: NOT_ALLOWED }
  const wind = parseWind(String(raw))
  if (!wind.ok) return { message: wind.message }
  const { error } = await found.supabase.rpc('save_heat_results', { p_heat: found.heat.id, p_wind: wind.value!, p_results: [], p_reason: '' })
  return error ? refused(error) : {}
}

/** One athlete's attempts (a1 to a10) or bars (h:150); their best becomes the result, and none clears it. */
export async function saveAttempts(competitionId: string, heatId: string, entryId: string, values: Record<string, string>): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found?.byAttempts || !UUID.test(entryId)) return { message: NOT_ALLOWED }
  const { supabase, heat, kind, windMeasured } = found

  const attempts: Record<string, string | number | null>[] = []
  let result: FieldResult | null
  if (kind === 'distance') {
    const series: (Attempt | null)[] = []
    for (let n = 1; n <= MAX_ATTEMPTS; n++) {
      const read = readAttempt(String(values[`a${n}`] ?? ''), windMeasured)
      if (!read.ok) return { message: read.message }
      if (read.value) attempts.push({ attempt_no: n, outcome: read.value.outcome, mark: read.value.mark, wind: read.value.wind })
      series.push(read.value)
    }
    if (afterRetired(series.map((a) => attemptText(a)))) return { message: RETIRED }
    result = seriesResult(series)
  } else {
    const heights = Object.keys(values)
      .filter((k) => /^h:\d{1,3}$/.test(k))
      .map((k) => Number(k.slice(2)))
      .filter((h) => h > 0)
      .sort((a, b) => a - b)
    const cells: { height: number; tries: string | null }[] = []
    for (const height of heights) {
      const read = readCell(String(values[`h:${height}`]))
      if (!read.ok) return { message: read.message }
      if (read.value && failuresInARow(cells.map((c) => c.tries)) >= 3) return { message: 'Out after three failures in a row.' }
      if (read.value) attempts.push({ height, outcome: read.value })
      cells.push({ height, tries: read.value })
    }
    if (afterRetired(cells.map((c) => c.tries))) return { message: RETIRED }
    result = heightResult(cells)
  }

  const note = result && (await currentResult(found, entryId))?.note
  const { error } = await supabase.rpc('save_field_attempts', {
    p_heat: heat.id,
    p_entry: entryId,
    p_attempts: attempts,
    p_result: result && { ...result, note },
    p_reason: '',
  })
  return error ? refused(error) : {}
}

/** Beside the result: who goes through, chosen by hand ('' lets the results decide), or the reaction time. */
export async function saveExtra(competitionId: string, heatId: string, entryId: string, change: ExtraChange): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found || !UUID.test(entryId)) return { message: NOT_ALLOWED }
  let values: { advance: string | null } | { reaction: number | null }
  if ('advance' in change) {
    if (!['', 'Q', 'q', '-'].includes(change.advance)) return { message: NOT_ALLOWED }
    values = { advance: change.advance || null }
  } else {
    const read = parseReaction(String(change.reaction))
    if (!read.ok) return { message: read.message }
    values = { reaction: read.value }
  }
  const { error } = await found.supabase
    .from('result_extras')
    .upsert({ event_round_id: found.heat.event_round_id, heat_id: heatId, entry_id: entryId, ...values }, { onConflict: 'heat_id,entry_id' })
  return error ? refused(error) : {}
}

/** Takes the last attempt (a3) or bar (h:160) back from everyone. Each athlete's result follows from what is left. */
export async function removeLast(competitionId: string, heatId: string, column: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  const [, letter, digits] = /^(a|h:)(\d{1,3})$/.exec(String(column)) ?? []
  if (!found?.byAttempts || !digits) return { message: NOT_ALLOWED }
  const { supabase, kind } = found
  const last = Number(digits)
  const [{ data, error }, { data: heat }] = await Promise.all([
    supabase.from('field_attempts').select('entry_id, attempt_no, height, outcome, mark, wind').eq('heat_id', heatId),
    supabase.from('heats').select('bar_heights').eq('id', heatId).maybeSingle(),
  ])
  if (error || (letter === 'a') !== (kind === 'distance')) return { message: NOT_ALLOWED }
  const at = (r: { attempt_no: number | null; height: number | null }) => r.attempt_no ?? r.height ?? 0
  if (data.some((r) => at(r) > last)) return { message: 'Someone has just gone past this one. Reload the page to see it.' }

  const answers = await Promise.all(
    [...new Set(data.filter((r) => at(r) === last).map((r) => r.entry_id))].map((entryId) =>
      saveAttempts(
        competitionId,
        heatId,
        entryId,
        Object.fromEntries(
          data
            .filter((r) => r.entry_id === entryId && at(r) < last)
            .map((r) =>
              kind === 'distance'
                ? [`a${at(r)}`, attemptText({ outcome: r.outcome as Attempt['outcome'], mark: r.mark, wind: r.wind }, { ascii: true })]
                : [`h:${at(r)}`, r.outcome],
            ),
        ),
      ),
    ),
  )
  const failed = answers.find((a) => a.message)
  if (failed || kind === 'distance') return failed ?? {}
  const left = (heat?.bar_heights ?? []).filter((x) => x !== last)
  const { error: barError } = await supabase.from('heats').update({ bar_heights: left.length ? left : null }).eq('id', heatId)
  return barError ? refused(barError) : {}
}

/** Whether the public sees this event. */
export async function setEventHidden(competitionId: string, eventId: string, hidden: boolean): Promise<Saved> {
  if (!UUID.test(competitionId) || !UUID.test(eventId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data, error } = await supabase.from('competition_events').update({ hidden: hidden === true }).eq('id', eventId).eq('competition_id', competitionId).select('id')
  return error || !data.length ? { message: NOT_ALLOWED } : {}
}

/** The bar heights of a high jump or pole vault, as typed: "1.50 1.55 1.60". */
export async function saveBarHeights(competitionId: string, heatId: string, raw: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found) return { message: NOT_ALLOWED }
  const read = readHeights(String(raw))
  if (!read.ok) return { message: read.message }
  const { data, error } = await found.supabase.from('heats').update({ bar_heights: read.value }).eq('id', heatId).select('id')
  if (error) return refused(error)
  return data.length ? {} : { message: NOT_ALLOWED }
}

/** Corrects one bar, in centimetres; what athletes did there, and the results it gave, move with it. */
export async function moveBar(competitionId: string, heatId: string, from: number, raw: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found || found.kind !== 'height' || !Number.isInteger(from)) return { message: NOT_ALLOWED }
  const to = parseMark(String(raw), 'height')
  if (!to.ok) return { message: to.message }
  const { error } = await found.supabase.rpc('move_bar', { p_heat: heatId, p_from: from, p_to: to.value })
  if (error?.message === 'bar_order') return { message: 'A height must stay between the ones beside it. Change those first.' }
  return error ? refused(error) : {}
}

/** Everyone still without a result did not start. */
export async function markDns(competitionId: string, heatId: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found) return { message: NOT_ALLOWED }
  const { supabase, heat } = found
  const [{ data: assigned }, { data: results }] = await Promise.all([
    supabase.from('heat_assignments').select('entry_id').eq('heat_id', heatId),
    supabase.from('current_results').select('entry_id').eq('heat_id', heatId),
  ])
  const have = new Set((results ?? []).map((r) => r.entry_id))
  const rows = (assigned ?? []).filter((a) => !have.has(a.entry_id)).map((a) => ({ entry: a.entry_id, status: 'dns' }))
  if (rows.length === 0) return {}
  const { error } = await supabase.rpc('save_heat_results', { p_heat: heatId, p_wind: heat.wind!, p_results: rows, p_reason: '' })
  return error ? refused(error) : {}
}

const FINISH_ERRORS: Record<string, string> = {
  same_person: 'You entered results here, so someone else must approve them: this meet asks for two people. A manager can change that in the Results menu (three dots).',
  first_approval_needed: 'These results need a first approval from another official before the final one.',
  same_approver: 'You gave the first approval, so another head official must give the final one.',
  results_incomplete: 'Not finished yet: someone has no result. Enter it, or choose DNS, DNF or DQ. "Mark DNS" in the menu does it for everyone left.',
}

/** The first of two approvals: the results stay pending until a head official gives the final one. */
export async function firstApproveHeat(competitionId: string, heatId: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found) return { message: NOT_ALLOWED }
  const { error } = await found.supabase.rpc('first_approve_heat', { p_heat: heatId })
  if (error && error.message !== 'already_official') return { message: FINISH_ERRORS[error.message] ?? saveErrorMessage(error, NOT_ALLOWED) }
  return {}
}

/** Finished: the results become official for everyone, and the boxes lock. */
export async function finishHeat(competitionId: string, heatId: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  if (!found) return { message: NOT_ALLOWED }
  const { error } = await found.supabase.from('heat_approvals').insert({ event_round_id: found.heat.event_round_id, heat_id: heatId })
  // Someone finished it a moment ago: that is what was asked for.
  if (error && error.message !== 'already_official') return { message: FINISH_ERRORS[error.message] ?? saveErrorMessage(error, NOT_ALLOWED) }
  return {}
}

export async function reopenHeat(competitionId: string, heatId: string, why: string): Promise<Saved> {
  const found = await findHeat(competitionId, heatId)
  const reason = String(why).trim()
  if (!found) return { message: NOT_ALLOWED }
  if (!reason) return { message: 'Say why, for the record.' }
  if (reason.length > 300) return { message: 'Keep the reason under 300 characters.' }
  const { data, error } = await found.supabase.from('heat_approvals').update({ revoke_reason: reason }).eq('heat_id', heatId).is('revoked_at', null).select('id')
  return error || !data.length ? { message: NOT_ALLOWED } : {}
}

/** Whether whoever entered results may also finish the heat. */
export async function setTwoPeople(competitionId: string, on: boolean): Promise<Saved> {
  if (!UUID.test(competitionId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data, error } = await supabase.from('competitions').update({ two_person_approval: on === true }).eq('id', competitionId).select('id')
  return error || !data.length ? { message: NOT_ALLOWED } : {}
}

/** The heats an athlete of this meet is in, by name or bib number: heat id to the names found there. */
export async function findAthletes(competitionId: string, search: string): Promise<Record<string, string[]>> {
  // Letters, digits, apostrophes and hyphens only: the words go into a filter.
  const words = String(search).slice(0, 80).replace(/[^\p{L}\p{N}'\- ]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 4)
  if (!UUID.test(competitionId) || words.length === 0) return {}
  const supabase = await createClient()
  let query = supabase
    .from('heat_assignments')
    .select('heat_id, heats!inner(event_rounds!inner(competition_events!inner(competition_id))), entries!inner(athletes!inner(first_name, last_name))')
    .eq('heats.event_rounds.competition_events.competition_id', competitionId)
    .limit(200)
  if (words.length === 1 && /^\d{1,5}$/.test(words[0]!)) {
    const { data: bib } = await supabase.from('bibs').select('athlete_id').eq('competition_id', competitionId).eq('number', Number(words[0])).maybeSingle()
    if (!bib) return {}
    query = query.eq('entries.athlete_id', bib.athlete_id)
  } else {
    for (const w of words) query = query.or(`first_name.ilike.%${w}%,last_name.ilike.%${w}%`, { referencedTable: 'entries.athletes' })
  }
  const { data, error } = await query
  if (error) console.error('findAthletes', error.message)
  const found: Record<string, string[]> = {}
  for (const row of data ?? []) (found[row.heat_id] ??= []).push(listName(row.entries.athletes!.first_name, row.entries.athletes!.last_name))
  return found
}
