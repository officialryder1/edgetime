import { describe as group, expect, it } from 'vitest'
import { changedFields, describe, recordFields, referencedIds, type AuditRow } from '@/lib/audit'
import { countryOptions, slugify } from '@/lib/orgs'

const SLUG_RULE = /^[a-z0-9]+(-[a-z0-9]+)*$/ // same as the organizations.slug check constraint

group('slugify', () => {
  it('makes a readable web-address name', () => {
    expect(slugify('Lagos Athletics Club')).toBe('lagos-athletics-club')
    expect(slugify("St. Gregory's College, Ikoyi")).toBe('st-gregory-s-college-ikoyi')
    expect(slugify('Track & Field Nigeria')).toBe('track-and-field-nigeria')
  })

  it('removes accents and always satisfies the database rule', () => {
    for (const name of ['École Française', '  --  ', '!!!', 'A'.repeat(300), 'Ọ̀yọ́ State Sports Council']) {
      const slug = slugify(name)
      expect(slug).toMatch(SLUG_RULE)
      expect(slug.length).toBeLessThanOrEqual(60)
    }
    expect(slugify('Ọ̀yọ́ State')).toBe('oyo-state')
  })
})

group('countryOptions', () => {
  it('puts Nigeria first and names countries in English', () => {
    const list = countryOptions()
    expect(list[0]).toEqual({ code: 'NG', name: 'Nigeria' })
    expect(list.find((c) => c.code === 'GH')?.name).toBe('Ghana')
    expect(new Set(list.map((c) => c.code)).size).toBe(list.length)
  })
})

group('audit sentences', () => {
  const look = {
    person: (id?: string | null) => (id === 'u1' ? 'Ada Obi' : 'someone'),
    org: (id?: string | null) => (id === 'o1' ? 'Lagos Athletics Club' : 'an organization'),
  }
  const row = (over: Partial<AuditRow>): AuditRow => ({
    id: 1,
    occurred_at: '2026-12-14T16:00:00Z',
    actor_id: 'u1',
    action: 'INSERT',
    table_name: 'public.organizations',
    row_id: 'o1',
    old_data: null,
    new_data: null,
    ...over,
  })

  it('describes a club accepting and declining athletes', () => {
    const member = (status: string) => describe(row({ table_name: 'public.club_members', new_data: { status, organization_id: 'o1' } }), look)
    expect(member('accepted')).toBe('Accepted an athlete into Lagos Athletics Club')
    expect(member('declined')).toBe('Declined or removed an athlete at Lagos Athletics Club')
    expect(member('left')).toBe('Took an athlete out of Lagos Athletics Club')
  })

  it('describes verification, grants and profile edits in plain words', () => {
    expect(
      describe(
        row({ action: 'UPDATE', old_data: { name: 'Lagos AC', verified_at: null }, new_data: { name: 'Lagos AC', verified_at: '2026-12-14' } }),
        look,
      ),
    ).toBe('Verified Lagos AC')
    expect(
      describe(row({ table_name: 'public.role_assignments', new_data: { role: 'coach', user_id: 'u1', organization_id: 'o1' } }), look),
    ).toBe('Granted Coach to Ada Obi at Lagos Athletics Club')
    expect(describe(row({ table_name: 'public.profiles', action: 'UPDATE', row_id: 'u1' }), look)).toBe('Ada Obi updated their details')
  })

  it('lists only fields that changed, ignoring updated_at', () => {
    const changes = changedFields(
      row({ action: 'UPDATE', old_data: { name: 'A', region: 'Lagos', updated_at: '1' }, new_data: { name: 'B', region: 'Lagos', updated_at: '2' } }),
      look,
    )
    expect(changes).toEqual([{ field: 'Name', from: 'A', to: 'B' }])
  })

  it('shows people, roles and times in plain words', () => {
    const changes = changedFields(
      row({ action: 'UPDATE', old_data: { verified_at: null, created_by: 'u1' }, new_data: { verified_at: '2026-12-14T16:25:43.054+00:00', created_by: 'u1' } }),
      look,
    )
    expect(changes).toEqual([{ field: 'Verified', from: 'empty', to: '14 Dec 2026, 17:25:43' }])
  })

  it('collects every person and organization an entry mentions', () => {
    const ids = referencedIds([
      row({ table_name: 'public.role_assignments', actor_id: 'u9', new_data: { user_id: 'u1', organization_id: 'o1' } }),
    ])
    expect(ids.people.sort()).toEqual(['u1', 'u9'])
    expect(ids.orgs).toEqual(['o1'])
  })

  it('describes invitations and never shows the token hash', () => {
    const inv = { email: 'b@x.ng', role: 'coach', organization_id: 'o1', token_hash: 'f'.repeat(64), invited_by: 'u1' }
    expect(describe(row({ table_name: 'public.invitations', new_data: inv }), look)).toBe(
      'Invited b@x.ng to Lagos Athletics Club as coach',
    )
    expect(
      describe(
        row({ table_name: 'public.invitations', action: 'UPDATE', old_data: inv, new_data: { ...inv, accepted_at: '2026-12-14', accepted_by: 'u1' } }),
        look,
      ),
    ).toBe('Ada Obi accepted the invitation to Lagos Athletics Club as coach')
    expect(
      describe(row({ table_name: 'public.invitations', action: 'UPDATE', old_data: inv, new_data: { ...inv, revoked_at: '2026-12-14' } }), look),
    ).toBe('Cancelled the invitation for b@x.ng to Lagos Athletics Club')
    const fields = recordFields(row({ table_name: 'public.invitations', new_data: inv }), look).map((f) => f.field)
    expect(fields).not.toContain('Token hash')
    expect(fields).toContain('Invited by')
  })
})
