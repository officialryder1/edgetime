'use server'

// Records a meet's results are measured against (migration 20270105000000_competition_records). RLS lets only the
// meet's managers change them.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text } from '@/lib/auth/validation'
import { isRecordKind } from '@/lib/records'
import { parseMark, type ResultKind } from '@/lib/results'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'

export async function addRecord(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const eventId = text(form, 'event_id')
  const values = { kind: text(form, 'kind'), mark: text(form, 'mark'), holder: text(form, 'holder').replace(/\s+/g, ' '), year: text(form, 'year') }
  if (!UUID.test(competitionId) || !UUID.test(eventId)) return { status: 'error', message: NOT_ALLOWED, values }

  const supabase = await createClient()
  const { data: ev } = await supabase.from('competition_events').select('id, event_definitions(result_type)').eq('id', eventId).eq('competition_id', competitionId).maybeSingle()
  const kind = ev?.event_definitions?.result_type as ResultKind | undefined
  if (!kind) return { status: 'error', message: NOT_ALLOWED, values }

  const fieldErrors: Record<string, string> = {}
  if (!isRecordKind(values.kind)) fieldErrors.kind = 'Choose which record.'
  const mark = parseMark(values.mark, kind)
  if (!mark.ok) fieldErrors.mark = mark.message
  if (values.holder.length > 120) fieldErrors.holder = 'Use at most 120 characters.'
  const year = values.year ? Number(values.year) : null
  if (values.year && (!/^\d{4}$/.test(values.year) || year! < 1900 || year! > new Date().getFullYear())) fieldErrors.year = 'Enter a year like 2019.'
  if (Object.keys(fieldErrors).length > 0 || !mark.ok) return { status: 'error', fieldErrors, values }

  const { error } = await supabase.from('competition_records').insert({
    competition_id: competitionId,
    competition_event_id: eventId,
    kind: values.kind,
    mark: mark.value,
    holder: values.holder || null,
    year,
  })
  if (error?.code === '23505') return { status: 'error', fieldErrors: { kind: 'This event already has that record. Remove it first to change it.' }, values }
  if (error) return { status: 'error', message: NOT_ALLOWED, values }
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  return { status: 'success', message: 'Record added.' }
}

export async function removeRecord(form: FormData) {
  const competitionId = text(form, 'competition_id')
  const id = text(form, 'id')
  if (!UUID.test(competitionId) || !UUID.test(id)) redirect('/account')
  const supabase = await createClient()
  const { data, error } = await supabase.from('competition_records').delete().eq('id', id).select('id')
  if (error || !data?.length) redirect(`/competitions/${competitionId}/records?notice=not-allowed`)
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  revalidatePath(`/results/${competitionId}`, 'layout')
  redirect(`/competitions/${competitionId}/records?notice=removed`)
}
