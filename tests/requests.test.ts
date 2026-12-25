import { describe, expect, it } from 'vitest'
import { filterRequests, requestsCsv, type RequestFilter, type RequestRow } from '@/lib/requests'

const row = (p: Partial<RequestRow>): RequestRow => ({
  id: p.id ?? 'x', status: 'pending', name: '', sortName: '', sex: null, countryCode: 'NG', photo: null, born: '2008', club: null, runners: [], byCoach: false,
  team: null, eventId: 'e100', event: '100m, Women', pb: null, sb: null, seed: null, below: null, askedAt: '2026-12-02', asked: '', note: null, entry: null, ...p,
})
const rows = [
  row({ id: 'a', name: 'Ada OKAFOR', sortName: 'OKAFOR Ada', club: 'Lagos Sprint Academy', askedAt: '2026-12-03' }),
  row({ id: 'b', name: 'Bísí ADÉBÁYỌ̀', sortName: 'ADÉBÁYỌ̀ Bísí', club: 'Edo Track Academy', status: 'declined', below: 'No best given (12.50 or faster)' }),
  row({ id: 'c', name: 'Edo A', sortName: 'Edo A', eventId: 'erelay', event: '4 × 100m relay, Women', runners: [{ name: 'Chi EZE', sex: 'female' }], askedAt: '2026-12-01', status: 'accepted', entry: 'scratched' }),
]
const all: RequestFilter = { search: '', status: '', event: '', club: '', standard: '', sort: 'event' }
const ids = (f: Partial<RequestFilter>) => filterRequests(rows, { ...all, ...f }).map((r) => r.id).join('')

describe('the requests table', () => {
  it('searches names, clubs and runners, without accents and in any order', () => {
    expect(ids({ search: 'adebayo bisi' })).toBe('b')
    expect(ids({ search: 'academy' })).toBe('ab')
    expect(ids({ search: 'eze' })).toBe('c')
    expect(ids({ search: 'nobody' })).toBe('')
  })
  it('filters', () => {
    expect(ids({ status: 'pending' })).toBe('a')
    expect(ids({ event: 'erelay' })).toBe('c')
    expect(ids({ club: 'Edo Track Academy' })).toBe('b')
    expect(ids({ standard: 'below' })).toBe('b')
    expect(ids({ standard: 'met' })).toBe('ac')
  })
  it('sorts without changing the rows it was given', () => {
    expect([ids({}), ids({ sort: 'first' }), ids({ sort: 'last' }), ids({ sort: 'name' })]).toEqual(['abc', 'cba', 'abc', 'bca'])
    expect(rows.map((r) => r.id).join('')).toBe('abc')
  })
  it('saves the rows as a spreadsheet file', () => {
    const lines = requestsCsv(rows).split('\r\n')
    expect(lines).toHaveLength(5)
    expect(lines[3]).toContain('Edo A')
    expect(lines[3]).toContain('"Accepted, entry scratched"')
  })
})
