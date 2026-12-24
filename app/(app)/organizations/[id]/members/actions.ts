'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { text, UUID } from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

const DONE: Record<string, string> = { accept: 'accepted', decline: 'declined', remove: 'removed' }

/** Accepts, declines or removes athletes who named this club. The database checks that the club may, and that they did. */
export async function decidePeople(form: FormData) {
  const orgId = text(form, 'organization_id')
  if (!UUID.test(orgId)) redirect('/account')
  const page = `/organizations/${orgId}/members`
  const notice = DONE[text(form, 'decision')]
  const people = form.getAll('person').filter((v): v is string => typeof v === 'string')
  if (!people.length) redirect(`${page}?notice=none`)

  const supabase = await createClient()
  const { data, error } = notice
    ? await supabase.rpc('decide_club_people', { p_org: orgId, p_people: people, p_accept: notice === 'accepted' })
    : { data: 0, error: null }
  revalidatePath(page)
  redirect(`${page}?notice=${error || !data ? 'failed' : notice}`)
}
