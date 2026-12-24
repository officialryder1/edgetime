'use server'

import { revalidatePath } from 'next/cache'
import { text, UUID } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

/** The signed-in athlete, or a coach for one of their athletes (`id`), leaves the club or asks it again. */
export async function leaveClub(form: FormData) {
  const id = text(form, 'id')
  const supabase = await createClient()
  const { error } = await supabase.rpc('leave_club', { p_managed: UUID.test(id) ? id : undefined, p_leave: text(form, 'leave') === '1' })
  if (error) throw new Error('The club could not be changed.')
  for (const path of ['/profile', '/account', '/my-athletes']) revalidatePath(path)
}
