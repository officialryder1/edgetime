// Email content. Plain functions so they can be unit-tested; sending lives in lib/email.ts.
// Emails use tables and inline styles because many mail apps ignore stylesheets.

export type EmailContent = { subject: string; html: string; text: string }

const BLUE = '#0068b8' // --sprint-deep: AA contrast with white text
const NIGHT = '#0c1e30'
const MUTED = '#4a5b6c'

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function layout({ preheader, body, origin }: { preheader: string; body: string; origin: string }): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>EdgeTime</title></head>
<body style="margin:0;padding:0;background:#f2f5f8;">
<span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f5f8;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:6px;border-top:4px solid ${BLUE};">
<tr><td style="padding:28px 28px 8px 28px;">
<img src="${escapeHtml(origin)}/brand/edgetime-lockup-blue.png" width="150" alt="EdgeTime" style="display:block;border:0;height:auto;">
</td></tr>
<tr><td style="padding:12px 28px 28px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${NIGHT};">
${body}
</td></tr>
</table>
<p style="max-width:520px;margin:16px auto 0 auto;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:${MUTED};">
EdgeTime, athletics meet management. <a href="${escapeHtml(origin)}" style="color:${MUTED};">${escapeHtml(origin.replace(/^https?:\/\//, ''))}</a>
</p>
</td></tr>
</table>
</body>
</html>`
}

/** A message a meet's manager wrote to those who registered. Their words are shown as plain text, never as markup. */
export function meetEmail({ competitionName, subject, body, link, replyTo, origin }: { competitionName: string; subject: string; body: string; link: string; replyTo: string | null; origin: string }): EmailContent {
  const why = `You get this email because you registered for ${competitionName} on EdgeTime. The organizer wrote it.`
  const reply = replyTo ? 'Reply to this email to reach the organizer.' : 'Nobody reads replies to this email.'
  const html = layout({
    origin,
    preheader: body.slice(0, 120),
    body: `<p style="margin:0 0 4px 0;font-size:14px;color:${MUTED};">${escapeHtml(competitionName)}</p>
<h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.25;font-style:italic;color:${NIGHT};">${escapeHtml(subject)}</h1>
<p style="margin:0 0 20px 0;">${escapeHtml(body).replace(/\r?\n/g, '<br>')}</p>
<p style="margin:0 0 20px 0;"><a href="${escapeHtml(link)}" style="font-weight:bold;color:${BLUE};">See the competition</a></p>
<p style="margin:0;font-size:14px;color:${MUTED};">${escapeHtml(why)} ${reply}</p>`,
  })
  return { subject: `${subject} (${competitionName})`, html, text: `${body}\n\nThe competition: ${link}\n\n${why} ${reply}` }
}

/** An organization admin invites someone to join their organization. */
export function invitationEmail({
  organizationName,
  roleLabel,
  link,
  email,
  days,
  origin,
}: {
  organizationName: string
  roleLabel: string
  link: string
  email: string
  days: number
  origin: string
}): EmailContent {
  const role = roleLabel.toLowerCase()
  const subject = `Join ${organizationName} on EdgeTime`
  const org = escapeHtml(organizationName)
  const html = layout({
    origin,
    preheader: `You're invited to join ${organizationName} as ${role}.`,
    body: `<h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.25;font-style:italic;color:${NIGHT};">Join ${org} on EdgeTime</h1>
<p style="margin:0 0 20px 0;">You're invited to join <strong>${org}</strong> as ${escapeHtml(role)}.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:6px;background:${BLUE};">
<a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 22px;font-weight:bold;color:#ffffff;text-decoration:none;">Accept the invitation</a>
</td></tr></table>
<p style="margin:20px 0 0 0;font-size:14px;color:${MUTED};">The link works once, for ${days} days, when you sign in or create an account with ${escapeHtml(email)}. If the button does not work, copy this address into your browser:<br><a href="${escapeHtml(link)}" style="color:${BLUE};word-break:break-all;">${escapeHtml(link)}</a></p>
<p style="margin:16px 0 0 0;font-size:14px;color:${MUTED};">If you weren't expecting this, you can ignore this email.</p>`,
  })
  const text = `You're invited to join ${organizationName} on EdgeTime as ${role}.

Accept the invitation: ${link}

The link works once, for ${days} days, when you sign in or create an account with ${email}.
If you weren't expecting this, you can ignore this email.`
  return { subject, html, text }
}
