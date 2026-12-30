'use server'

// Emails to the people registered for a meet (migration 20270309000000_competition_emails). The database checks who may
// send, picks the addresses and holds the limits; the addresses stay on the server.
import { revalidatePath } from 'next/cache'
import { requireViewer } from '@/lib/auth/session'
import type { FormState } from '@/lib/auth/form-state'
import { text, UUID } from '@/lib/auth/validation'
import { emailConfigured, sendToEach } from '@/lib/email'
import { meetEmail } from '@/lib/email-templates'
import { publicSiteUrl } from '@/lib/hosts'
import { MEET_BODY_MAX, MEET_SUBJECT_MAX, isAudience, people } from '@/lib/meet-email'
import { siteOrigin } from '@/lib/site-origin'

const REFUSED: Record<string, string> = {
  not_allowed: 'Only this competition’s organizers can email the athletes.',
  already_sent: 'This message was already sent. Look at the list of sent messages before you send another.',
  too_many_emails: 'This competition has sent 5 messages in the last 24 hours, which is the most it can. Try again tomorrow.',
  daily_limit: 'Nothing was sent: this would go over the number of emails EdgeTime can send in a day. Send it tomorrow, or to accepted athletes only.',
  nobody: 'There is nobody to send this to.',
}

export async function emailRegistered(_prev: FormState, form: FormData): Promise<FormState> {
  const competitionId = text(form, 'competition_id')
  const id = text(form, 'id')
  const audience = text(form, 'audience')
  const subject = text(form, 'subject').replace(/\s+/g, ' ')
  const body = text(form, 'body')
  if (!UUID.test(competitionId) || !UUID.test(id) || !isAudience(audience)) return { status: 'error', message: 'Something went wrong. Reload the page and try again.' }
  if (!subject || !body || subject.length > MEET_SUBJECT_MAX || body.length > MEET_BODY_MAX) return { status: 'error', message: 'Write a subject and a message first.' }
  if (!emailConfigured()) return { status: 'error', message: 'Nothing was sent: email is not switched on here.' }

  const page = `/competitions/${competitionId}/entries/email`
  const { supabase } = await requireViewer(page)
  const { data: c } = await supabase.from('competitions').select('name, contact_email').eq('id', competitionId).maybeSingle()
  if (!c) return { status: 'error', message: 'This competition could not be found.' }

  const { data: to, error } = await supabase.rpc('start_competition_email', { p_id: id, p_competition: competitionId, p_audience: audience, p_subject: subject, p_body: body })
  if (error) return { status: 'error', message: REFUSED[error.message] ?? 'Nothing was sent. Try again in a moment.' }

  const origin = publicSiteUrl()?.origin ?? (await siteOrigin())
  const content = meetEmail({ competitionName: c.name, subject, body, link: `${origin}/results/${competitionId}`, replyTo: c.contact_email, origin })
  const sent = await sendToEach(to, content, { key: id, replyTo: c.contact_email })
  await supabase.rpc('finish_competition_email', { p_id: id, p_sent: sent })
  revalidatePath(page)

  if (sent === 0) return { status: 'error', message: 'Nothing was sent: the email service did not accept it. Try again later.' }
  if (sent < to.length) return { status: 'error', message: `Sent to ${sent} of ${people(to.length)}. The email service refused the rest.` }
  return { status: 'success', message: `Sent to ${people(sent)}.` }
}
