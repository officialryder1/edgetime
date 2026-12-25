import { describe, expect, it } from 'vitest'
import { competitionAccess } from '@/lib/competition-roles'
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
    expect(competitionAccess([on('referee')], C)).toMatchObject({ canManage: false, canApprove: true, canEnterResults: true, grantable: [] })
    expect(competitionAccess([on('results_official')], C)).toMatchObject({ canApprove: false, canEnterResults: true, isStaff: true })
    expect(competitionAccess([on('check_in_official')], C)).toMatchObject({ canManage: false, canEnterResults: false, canCheckIn: true, checkInOnly: true, isStaff: true, grantable: [] })
    expect(competitionAccess([on('check_in_official'), on('competition_viewer')], C).checkInOnly).toBe(false)
    expect(competitionAccess([on('check_in_official'), on('results_official')], C).checkInOnly).toBe(false)
    expect(competitionAccess([on('competition_viewer')], C)).toMatchObject({ canEnterResults: false, canCheckIn: false, isStaff: true, grantable: [] })
  })

  it('a role on another competition, or an organization role other than admin, gives nothing here', () => {
    const none = { canManage: false, isStaff: false, grantable: [] }
    expect(competitionAccess([on('competition_manager', 'c2')], C)).toMatchObject(none)
    expect(competitionAccess([{ role: 'coach', organization_id: 'o1', competition_id: null }], C)).toMatchObject(none)
    expect(competitionAccess([{ role: 'org_admin', organization_id: 'o2', competition_id: null }], C)).toMatchObject(none)
  })
})
