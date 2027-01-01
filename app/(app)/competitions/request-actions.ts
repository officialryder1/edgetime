'use server'

import { revalidatePath } from 'next/cache'
import { UUID } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

const FAILED = 'Nothing was changed. Check your connection, or whether you may still manage this competition, and try again.'

/** Accepts or declines the ticked requests; the database checks the manager on each one. */
export async function decideRequests(competitionId: string, ids: string[], accept: boolean, note: string): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(competitionId) || !Array.isArray(ids) || ids.length === 0 || ids.length > 5000 || !ids.every((id) => typeof id === 'string' && UUID.test(id)) || typeof note !== 'string') {
    return { ok: false, message: FAILED }
  }
  const supabase = await createClient()
  let done = 0
  if (accept) {
    const { data, error } = await supabase.rpc('accept_registrations', { p_ids: ids })
    if (error) return { ok: false, message: FAILED }
    done = data
  } else {
    const reason = note.trim().slice(0, 200) || undefined
    for (let i = 0; i < ids.length; i += 10) {
      const batch = await Promise.all(ids.slice(i, i + 10).map((id) => supabase.rpc('decide_registration', { p_id: id, p_accept: false, p_note: reason })))
      done += batch.filter((r) => !r.error).length
    }
  }
  revalidatePath(`/competitions/${competitionId}`, 'layout')

  const what = `${done} ${done === 1 ? 'request' : 'requests'} ${accept ? 'accepted' : 'declined'}.`
  if (done === ids.length) return { ok: true, message: what }
  const left = ids.length - done
  return {
    ok: false,
    message: `${done === 0 ? '' : `${what} `}${left} could not be ${accept ? 'accepted' : 'declined'}. ${
      accept
        ? 'The event may be full, a relay team with that name or one of its athletes may already be entered, or someone else has just decided it.'
        : 'Someone else may have just decided it.'
    }`,
  }
}
