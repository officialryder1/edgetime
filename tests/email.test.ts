import { describe, expect, it } from 'vitest'
import { escapeHtml, invitationEmail } from '@/lib/email-templates'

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
