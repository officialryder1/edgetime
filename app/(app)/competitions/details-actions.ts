'use server'

// The Details page saves each setting by itself, the moment an organizer leaves it.
import { revalidatePath } from 'next/cache'
import { UUID } from '@/lib/auth/validation'
import { changedColumns, COMPETITION_COLUMNS, type CompetitionInput, competitionInput, validateCompetition } from '@/lib/competitions'
import { createClient } from '@/lib/supabase/server'

export type DetailName = keyof CompetitionInput | 'checkIn' | 'scoreBy'
export type DetailResult = { ok: true } | { ok: false; message?: string; fieldErrors?: Partial<Record<DetailName, string>> }

/**
 * Saves the settings in `patch`, checked together with everything else saved on the meet (so a new first day can't
 * land after the last one). Only the columns that change are written, so two managers working on different settings
 * don't undo each other.
 */
export async function saveDetails(id: string, patch: Partial<Record<DetailName, string>>): Promise<DetailResult> {
  if (typeof id !== 'string' || !UUID.test(id) || typeof patch !== 'object' || patch === null) return { ok: false, message: 'This competition could not be found.' }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { ok: false, message: 'Your session has ended. Sign in again.' }

  const { data: saved } = await supabase.from('competitions').select(`${COMPETITION_COLUMNS}, check_in, score_by`).eq('id', id).maybeSingle()
  if (!saved) return { ok: false, message: 'This competition could not be found.' }

  const before = competitionInput(saved)
  const after = { ...before }
  for (const key of Object.keys(before) as (keyof CompetitionInput)[]) {
    const value = patch[key]
    if (typeof value === 'string') after[key] = value.trim()
  }
  after.name = after.name.replace(/\s+/g, ' ')
  const checked = validateCompetition(after)
  if (!checked.ok) return { ok: false, fieldErrors: checked.fieldErrors }

  const change = {
    ...changedColumns(saved, checked.row),
    ...(typeof patch.checkIn === 'string' && (patch.checkIn === 'on') !== saved.check_in && { check_in: patch.checkIn === 'on' }),
    ...((patch.scoreBy === 'clubs' || patch.scoreBy === 'teams') && patch.scoreBy !== saved.score_by && { score_by: patch.scoreBy }),
  }
  if (Object.keys(change).length === 0) return { ok: true }

  const { data, error } = await supabase.from('competitions').update(change).eq('id', id).select('id')
  // RLS hides the row from non-managers, so a refused update comes back empty rather than as an error.
  if (error || !data?.[0]) return { ok: false, message: 'Not saved. You may not have permission to change this competition.' }

  // Revalidating redraws the page before the answer goes back, so only what the console's own menu shows does it; the
  // page refreshes itself quietly after the other settings.
  if (['name', 'starts_at', 'ends_at', 'timezone'].some((column) => column in change)) revalidatePath('/competitions', 'layout')
  return { ok: true }
}
