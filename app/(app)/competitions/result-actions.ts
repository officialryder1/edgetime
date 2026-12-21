'use server'

// Results of a heat: entering, correcting, approving and withdrawing an approval. The database keeps every
// version, checks who may do what, and applies two-person approval (migration 20261218000000_results).
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { saveErrorMessage, type FormState } from '@/lib/auth/form-state'
import { text } from '@/lib/auth/validation'
import { MAX_ATTEMPTS, failuresInARow, heightResult, readAttempt, readCell, readHeights, seriesResult, type FieldResult } from '@/lib/field'
import { isResultStatus, parseMark, parseWind, type ResultKind, type ResultStatus } from '@/lib/results'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition’s results.'

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`, 'layout')
}

function back(competitionId: string, roundId: string, notice: string): never {
  redirect(`/competitions/${competitionId}/results?round=${roundId}&notice=${notice}`)
}

/** Saves a heat's results. Blank rows are left out; only changed results become new versions. */
export async function saveHeatResults(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const heatId = text(form, 'heat_id')
  const entries = form.getAll('entry').filter((v): v is string => typeof v === 'string' && UUID.test(v))
  const values: Record<string, string> = { wind: text(form, 'wind'), reason: text(form, 'reason') }
  for (const id of entries) {
    for (const f of ['mark', 'status', 'wind', 'note']) values[`${f}:${id}`] = text(form, `${f}:${id}`)
  }
  if (!UUID.test(competitionId) || !UUID.test(heatId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: heat } = await supabase
    .from('heats')
    .select('id, event_rounds(competition_events(competition_id, event_definitions(result_type, category, wind_measured)))')
    .eq('id', heatId)
    .maybeSingle()
  const event = heat?.event_rounds?.competition_events
  const def = event?.event_definitions
  if (!heat || !def || event.competition_id !== competitionId) return { status: 'error', message: NOT_ALLOWED, values }
  const kind = def.result_type as ResultKind
  const isJump = def.category === 'jump'
  const heatWind = def.wind_measured && !isJump
  const athleteWind = def.wind_measured && isJump

  const fieldErrors: Record<string, string> = {}
  let wind: number | null = null
  if (heatWind) {
    const w = parseWind(values.wind!)
    if (w.ok) wind = w.value
    else fieldErrors.wind = w.message
  }

  const rows: { entry: string; status: ResultStatus; mark: number | null; wind: number | null; note: string | null }[] = []
  for (const id of entries) {
    const rawStatus = values[`status:${id}`]!
    const status: ResultStatus = isResultStatus(rawStatus) ? rawStatus : 'ok'
    const rawMark = values[`mark:${id}`]!
    if (status === 'ok' && rawMark === '') continue
    let mark: number | null = null
    if (status === 'ok') {
      const m = parseMark(rawMark, kind)
      if (m.ok) mark = m.value
      else fieldErrors[`mark:${id}`] = m.message
    }
    let w: number | null = null
    if (athleteWind && status === 'ok') {
      const p = parseWind(values[`wind:${id}`]!)
      if (p.ok) w = p.value
      else fieldErrors[`wind:${id}`] = p.message
    }
    const note = values[`note:${id}`]!.slice(0, 100) || null
    rows.push({ entry: id, status, mark, wind: w, note })
  }
  if (values.reason!.length > 300) fieldErrors.reason = 'Keep the reason under 300 characters.'
  if (Object.keys(fieldErrors).length > 0) {
    return { status: 'error', message: 'Some results need fixing before they can be saved.', fieldErrors, values }
  }

  const { data: changed, error } = await supabase.rpc('save_heat_results', {
    p_heat: heatId,
    p_wind: wind,
    p_results: rows,
    p_reason: values.reason || null,
  })
  if (error?.message === 'reason_required') {
    return {
      status: 'error',
      fieldErrors: { reason: 'These results are official. Say why they change; the approval is then withdrawn until someone approves again.' },
      values,
    }
  }
  if (error) return { status: 'error', message: saveErrorMessage(error, NOT_ALLOWED), values }

  refresh(competitionId)
  const n = changed ?? 0
  return {
    status: 'success',
    message: n === 0 ? 'Nothing had changed, so nothing was saved.' : `Saved ${n} ${n === 1 ? 'change' : 'changes'}.`,
    values: { ...values, reason: '' },
  }
}

const APPROVE_NOTICES: Record<string, string> = {
  same_person: 'same-person',
  results_incomplete: 'incomplete',
  already_official: 'already-official',
}

export async function approveHeat(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const heatId = text(form, 'heat_id')
  if (!UUID.test(competitionId) || !UUID.test(roundId) || !UUID.test(heatId)) redirect('/account')
  const supabase = await createClient()
  const { error } = await supabase.from('heat_approvals').insert({ event_round_id: roundId, heat_id: heatId })
  if (error) back(competitionId, roundId, APPROVE_NOTICES[error.message] ?? 'not-allowed')
  refresh(competitionId)
  back(competitionId, roundId, 'approved')
}

export async function withdrawApproval(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const heatId = text(form, 'heat_id')
  const reason = text(form, 'reason')
  const values = { reason }
  if (!UUID.test(competitionId) || !UUID.test(roundId) || !UUID.test(heatId)) return { status: 'error', message: NOT_ALLOWED, values }
  if (!reason) return { status: 'error', fieldErrors: { reason: 'Say why, for the record.' }, values }
  if (reason.length > 300) return { status: 'error', fieldErrors: { reason: 'Keep it under 300 characters.' }, values }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('heat_approvals')
    .update({ revoke_reason: reason })
    .eq('heat_id', heatId)
    .is('revoked_at', null)
    .select('id')
  if (error || !data?.length) return { status: 'error', message: NOT_ALLOWED, values }
  refresh(competitionId)
  back(competitionId, roundId, 'withdrawn')
}

export async function setApprovalMode(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const roundId = text(form, 'round_id')
  const twoPeople = text(form, 'two_person') === 'yes'
  if (!UUID.test(competitionId)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('competitions')
    .update({ two_person_approval: twoPeople })
    .eq('id', competitionId)
    .select('id')
  const notice = error || !data?.length ? 'not-allowed' : twoPeople ? 'two-people' : 'one-person'
  refresh(competitionId)
  redirect(`/competitions/${competitionId}/results?${UUID.test(roundId) ? `round=${roundId}&` : ''}notice=${notice}`)
}

// ---------------------------------------------------------------- field events, attempt by attempt

/** Saves one athlete's attempts in a field-event heat; their best becomes their result (lib/field.ts). */
export async function saveFieldAttempts(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const heatId = text(form, 'heat_id')
  const entryId = text(form, 'entry_id')
  const values: Record<string, string> = { reason: text(form, 'reason') }
  for (const [k] of form.entries()) if (/^(a[1-6]|h:\d{1,3})$/.test(k)) values[k] = text(form, k)
  if (!UUID.test(competitionId) || !UUID.test(heatId) || !UUID.test(entryId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: heat } = await supabase
    .from('heats')
    .select('id, bar_heights, event_rounds(competition_events(event_definitions(result_type, wind_measured)))')
    .eq('id', heatId)
    .maybeSingle()
  const def = heat?.event_rounds?.competition_events?.event_definitions
  if (!heat || !def || (def.result_type !== 'distance' && def.result_type !== 'height')) return { status: 'error', message: NOT_ALLOWED, values }

  const fieldErrors: Record<string, string> = {}
  const attempts: Record<string, string | number | null>[] = []
  let result: FieldResult | null
  if (def.result_type === 'distance') {
    const series = []
    for (let n = 1; n <= MAX_ATTEMPTS; n++) {
      const read = readAttempt(values[`a${n}`] ?? '', def.wind_measured)
      if (!read.ok) fieldErrors[`a${n}`] = read.message
      else if (read.value) attempts.push({ attempt_no: n, outcome: read.value.outcome, mark: read.value.mark, wind: read.value.wind })
      series.push(read.ok ? read.value : null)
    }
    result = seriesResult(series)
  } else {
    const heights = Object.keys(values)
      .filter((k) => k.startsWith('h:'))
      .map((k) => Number(k.slice(2)))
      .filter((h) => h > 0 && h < 1000)
      .sort((a, b) => a - b)
    const cells: { height: number; tries: string | null }[] = []
    for (const h of heights) {
      const read = readCell(values[`h:${h}`] ?? '')
      if (!read.ok) fieldErrors[`h:${h}`] = read.message
      else if (read.value && failuresInARow(cells.map((c) => c.tries)) >= 3) fieldErrors[`h:${h}`] = 'Out after three failures in a row.'
      else if (read.value) attempts.push({ height: h, outcome: read.value })
      cells.push({ height: h, tries: read.ok ? read.value : null })
    }
    result = heightResult(cells)
  }
  if (values.reason!.length > 300) fieldErrors.reason = 'Keep the reason under 300 characters.'
  if (Object.keys(fieldErrors).length > 0) return { status: 'error', message: 'Some attempts need fixing.', fieldErrors, values }

  const { data: changed, error } = await supabase.rpc('save_field_attempts', {
    p_heat: heatId,
    p_entry: entryId,
    p_attempts: attempts,
    p_result: result,
    p_reason: values.reason || '',
  })
  if (error?.message === 'reason_required') {
    return {
      status: 'error',
      fieldErrors: { reason: 'This heat is official. Say why the attempts change; the approval is then withdrawn until someone approves again.' },
      values,
    }
  }
  if (error) return { status: 'error', message: saveErrorMessage(error, NOT_ALLOWED), values }
  refresh(competitionId)
  return { status: 'success', message: (changed ?? 0) === 0 ? 'No change.' : 'Saved.', values: { ...values, reason: '' } }
}

/** Sets the bar heights of a high jump or pole vault heat. */
export async function saveBarHeights(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const heatId = text(form, 'heat_id')
  const values = { heights: text(form, 'heights') }
  if (!UUID.test(competitionId) || !UUID.test(heatId)) return { status: 'error', message: NOT_ALLOWED, values }
  const read = readHeights(values.heights)
  if (!read.ok) return { status: 'error', fieldErrors: { heights: read.message }, values }

  const supabase = await createClient()
  const { data, error } = await supabase.from('heats').update({ bar_heights: read.value }).eq('id', heatId).select('id')
  if (error) return { status: 'error', message: saveErrorMessage(error, NOT_ALLOWED), values }
  if (!data?.length) return { status: 'error', message: NOT_ALLOWED, values }
  refresh(competitionId)
  return { status: 'success', message: 'Bar heights saved.', values }
}
