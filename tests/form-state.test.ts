import { describe, expect, it } from 'vitest'
import { NOT_REACHED, keepTypedOnFailure, saveErrorMessage, type FormState } from '@/lib/auth/form-state'

const NOT_ALLOWED = 'not allowed'

describe('saveErrorMessage', () => {
  it('says not allowed only for a refused permission', () => {
    expect(saveErrorMessage({ code: '42501', message: 'not_allowed' }, NOT_ALLOWED)).toBe(NOT_ALLOWED)
  })
  it('tells the database checks apart from a lost connection', () => {
    expect(saveErrorMessage({ code: '23514', message: 'not_on_start_list' }, NOT_ALLOWED)).toMatch(/no longer on the start list/)
    expect(saveErrorMessage({ code: '22023', message: 'bad_results' }, NOT_ALLOWED)).toMatch(/refused this change/)
    for (const lost of [{ code: '', message: 'TypeError: fetch failed' }, { message: 'timeout' }, { code: 'PGRST301', message: 'JWT expired' }]) {
      expect(saveErrorMessage(lost, NOT_ALLOWED)).toMatch(/could not reach its database/)
    }
  })
})

describe('keepTypedOnFailure', () => {
  const form = () => {
    const f = new FormData()
    f.set('mark:a1', '10.85')
    f.set('wind', '+1.2')
    return f
  }
  it('passes the action’s own answer through', async () => {
    const ok: FormState = { status: 'success', message: 'Saved.' }
    expect(await keepTypedOnFailure(async () => ok)({ status: 'idle' }, form())).toBe(ok)
  })
  it('keeps what was typed when the request fails', async () => {
    const offline = keepTypedOnFailure(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await offline({ status: 'idle' }, form())).toEqual({ status: 'error', message: NOT_REACHED, values: { 'mark:a1': '10.85', wind: '+1.2' } })
  })
})
