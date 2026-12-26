import { describe, expect, it } from 'vitest'
import { competitionAccess, officialLabel } from '@/lib/competition-roles'
import type { AppRole } from '@/lib/orgs'

const C = { id: 'c1', organizationId: 'o1', isPlatformAdmin: false }
const on = (role: AppRole, competition_id = 'c1') => ({ role, organization_id: null, competition_id })

describe('competitionAccess', () => {
  it('org admins and platform admins do everything and grant every role', () => {
    const admin = competitionAccess([{ role: 'org_admin', organization_id: 'o1', competition_id: null }], C)
    expect(admin).toMatchObject({ canDelete: true, canManage: true, canApprove: true, canEnterResults: true, isStaff: true })
    expect(admin.grantable).toContain('competition_manager')
    expect(competitionAccess([], { ...C, isPlatformAdmin: true }).grantable).toHaveLength(5)
  })

  it('managers grant every role but their own and cannot delete', () => {
    const m = competitionAccess([on('competition_manager')], C)
    expect(m).toMatchObject({ canDelete: false, canManage: true, canApprove: true })
    expect(m.grantable).toEqual(['referee', 'results_official', 'check_in_official', 'competition_viewer'])
  })

  it('referees approve, officials only enter, check-in officials only check in, viewers only see', () => {
    expect(competitionAccess([on('referee')], C)).toMatchObject({ canManage: false, canApprove: true, canEnterResults: true, desk: ['/check-in', '/results'], grantable: [] })
    expect(competitionAccess([on('results_official')], C)).toMatchObject({ canApprove: false, canEnterResults: true, desk: ['/check-in', '/results'], isStaff: true })
    expect(competitionAccess([on('check_in_official')], C)).toMatchObject({ canManage: false, canEnterResults: false, canCheckIn: true, desk: ['/check-in'], isStaff: true, grantable: [] })
    expect(competitionAccess([on('check_in_official'), on('competition_viewer')], C).desk).toBeNull()
    expect(competitionAccess([on('check_in_official'), on('results_official')], C).desk).toEqual(['/check-in', '/results'])
    expect(competitionAccess([on('competition_viewer')], C)).toMatchObject({ canEnterResults: false, canCheckIn: false, isStaff: true, grantable: [] })
  })

  const LJ = { id: 'lj', category: 'jump' } as const
  const SP = { id: 'sp', category: 'throw' } as const
  const M100 = { id: '100m', category: 'sprint' } as const

  it('an event official for a kind gets every event of it, and picked ones besides', () => {
    const a = competitionAccess([{ ...on('results_official'), event_groups: ['track'], event_ids: ['lj'] }], C)
    expect([M100, { id: 'dec', category: 'combined' } as const, LJ, { id: 'hj', category: 'jump' } as const, SP].map((e) => a.forEvent(e).canEnterResults)).toEqual([true, true, true, false, false])
    expect(a.desk).toEqual(['/check-in', '/results'])
    expect([officialLabel([]), officialLabel(['track']), officialLabel(['throw', 'jump']), officialLabel(['jump', 'track', 'throw'])]).toEqual([
      'Event official', 'Track official', 'Jump and throw official', 'Track, jump and throw official',
    ])
  })

  it('officials for some events act there only, on their own two pages', () => {
    const some = (role: AppRole, ...event_ids: string[]) => ({ ...on(role), event_ids })
    const jump = competitionAccess([some('results_official', 'lj')], C)
    expect(jump).toMatchObject({ desk: ['/check-in', '/results'], canManage: false })
    expect(jump.forEvent(LJ)).toEqual({ canApprove: false, canEnterResults: true, canCheckIn: true })
    expect(jump.forEvent(SP)).toEqual({ canApprove: false, canEnterResults: false, canCheckIn: false })
    const call = competitionAccess([some('check_in_official', 'lj')], C)
    expect(call.desk).toEqual(['/check-in'])
    expect([call.forEvent(LJ), call.forEvent(SP)].map((a) => [a.canCheckIn, a.canEnterResults])).toEqual([[true, false], [false, false]])
    const both = competitionAccess([some('referee', 'lj'), some('results_official', 'sp'), on('check_in_official')], C)
    expect([both.forEvent(LJ).canApprove, both.forEvent(SP).canApprove, both.forEvent(M100).canCheckIn]).toEqual([true, false, true])
    expect(competitionAccess([some('referee', 'lj'), on('competition_viewer')], C).desk).toBeNull()
    expect(competitionAccess([some('referee', 'lj'), on('competition_manager')], C)).toMatchObject({ desk: null, canManage: true })
  })

  it('a role on another competition, or an organization role other than admin, gives nothing here', () => {
    const none = { canManage: false, isStaff: false, grantable: [] }
    expect(competitionAccess([on('competition_manager', 'c2')], C)).toMatchObject(none)
    expect(competitionAccess([{ role: 'coach', organization_id: 'o1', competition_id: null }], C)).toMatchObject(none)
    expect(competitionAccess([{ role: 'org_admin', organization_id: 'o2', competition_id: null }], C)).toMatchObject(none)
  })
})
