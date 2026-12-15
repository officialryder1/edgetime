// Sending email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// No SDK: one fetch keeps the dependency list short. Without RESEND_API_KEY, nothing is sent and
// callers fall back to showing the link (sign-up and password emails go through Supabase Auth's
// SMTP setting instead, which also points at Resend).
import 'server-only'
import type { EmailContent } from '@/lib/email-templates'

const DEFAULT_FROM = 'EdgeTime <no-reply@edgetime.ng>'

export type SendResult = { ok: true; id: string } | { ok: false; reason: 'not_configured' | 'failed' }

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY)
}

export async function sendEmail(to: string, content: EmailContent): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY
  if (!key) return { ok: false, reason: 'not_configured' }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || DEFAULT_FROM,
        to: [to],
        subject: content.subject,
        html: content.html,
        text: content.text,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      // Status only: the response can echo the recipient, which does not belong in logs.
      console.error(`Resend refused an email: HTTP ${res.status}`)
      return { ok: false, reason: 'failed' }
    }
    const data = (await res.json()) as { id?: string }
    return { ok: true, id: data.id ?? '' }
  } catch {
    console.error('Resend could not be reached')
    return { ok: false, reason: 'failed' }
  }
}
