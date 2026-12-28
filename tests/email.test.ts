import { describe, expect, it } from 'vitest'
import { escapeHtml, invitationEmail, meetEmail } from '@/lib/email-templates'
import { sentText } from '@/lib/meet-email'

describe('invitation email', () => {
  const base = {
    organizationName: 'Benin <Athletics> & Co',
    roleLabel: 'Coach',
    link: 'https://edgetime.ng/invite/abc',
    email: 'coach@example.com',
    days: 14,
    origin: 'https://edgetime.ng',
  }
  it('names the organization and role, and carries the link in both parts', () => {
    const e = invitationEmail(base)
    expect(e.subject).toBe('Join Benin <Athletics> & Co on EdgeTime')
    expect(e.text).toContain('as coach')
    expect(e.text).toContain(base.link)
    expect(e.html).toContain(`href="${base.link}"`)
    expect(e.html).toContain('14 days')
  })
  it('escapes names so they cannot inject markup', () => {
    const e = invitationEmail(base)
    expect(e.html).toContain('Benin &lt;Athletics&gt; &amp; Co')
    expect(e.html).not.toContain('<Athletics>')
    expect(escapeHtml(`"'`)).toBe('&quot;&#39;')
  })
})

describe('message to registered athletes', () => {
  const e = meetEmail({ competitionName: 'Zz <Meet>', subject: 'Report <b>time</b>', body: 'Be here at 8\n<script>x</script>', link: 'https://edgetime.ng/results/1', replyTo: null, origin: 'https://edgetime.ng' })
  it('shows what the organizer typed as text, with its line breaks', () => {
    expect(e.html).toContain('Be here at 8<br>&lt;script&gt;')
    expect(e.html).not.toMatch(/<script>|<b>|<Meet>/)
    expect(e.text).toContain('Be here at 8\n<script>')
    expect(e.subject).toBe('Report <b>time</b> (Zz <Meet>)')
    expect(e.text).toContain('Nobody reads replies')
  })
  it('says what became of it', () => {
    expect(sentText(1, 1)).toBe('Sent to 1 person')
    expect(sentText(100, 250)).toBe('Sent to 100 of 250 people')
    expect(sentText(0, 3)).toBe('Not sent')
    expect(sentText(null, 3)).toContain('Not confirmed')
  })
})
