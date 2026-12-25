'use server'

// The events under Registration on the Details page: saves each box by itself. RLS allows these writes only to the competition's managers.
import { revalidatePath } from 'next/cache'
import type { Saved } from '@/app/(app)/competitions/result-actions'
import { UUID } from '@/lib/auth/validation'
import { readMark } from '@/lib/registration-marks'
import { createClient } from '@/lib/supabase/server'

const NOT_ALLOWED = 'That change was not made. You may not have permission to change this competition.'

export type EventRegistration = { open: boolean } | { max: string } | { standard: string }

/** Whether one event takes requests, how many entries it takes, or its entry standard. An empty box means no limit. */
export async function saveEventRegistration(eventId: string, change: EventRegistration): Promise<Saved> {
  if (!UUID.test(eventId)) return { message: NOT_ALLOWED }
  const supabase = await createClient()
  const { data: event } = await supabase.from('competition_events').select('competition_id, event_definitions(category, result_type, road_race_profile)').eq('id', eventId).maybeSingle()
  const def = event?.event_definitions
  if (!event || !def) return { message: NOT_ALLOWED }

  let values: { entries_open: boolean } | { max_entries: number | null } | { entry_standard: number | null }
  if ('open' in change) values = { entries_open: change.open === true }
  else if ('max' in change) {
    const typed = String(change.max).trim()
    if (typed && !/^[1-9]\d{0,3}$/.test(typed)) return { message: 'Number of entries: write a whole number from 1 to 9999, or leave it empty for no limit.' }
    values = { max_entries: typed ? Number(typed) : null }
  } else {
    if (def.category === 'relay') return { message: 'Relays have no entry standard.' }
    const read = readMark(String(change.standard), 'pb', def)
    if (!read.ok) return { message: `Entry standard: ${read.message}` }
    values = { entry_standard: read.value as number | null }
  }
  const { data, error } = await supabase.from('competition_events').update(values).eq('id', eventId).select('id')
  if (error || !data?.length) return { message: NOT_ALLOWED }
  revalidatePath(`/competitions/${event.competition_id}`, 'layout')
  return {}
}
