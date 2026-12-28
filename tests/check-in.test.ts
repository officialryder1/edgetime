import { describe, expect, it } from 'vitest'
import { allRows, inChunks } from '@/lib/all-rows'
import { byPerson, checkInState, findEntries, sortEvents, type CheckInEntry, type CheckInEvent, type CheckInFilter } from '@/lib/check-in'

const at = (minutes: number) => minutes * 60_000
const event = (p: Partial<CheckInEvent>): CheckInEvent => ({ id: 'x', category: 'sprint', label: '', start: null, opens: null, closes: null, day: null, startTime: null, opensText: null, closesText: null, savedText: null, ...p })
const events = [
  event({ id: 'e100', start: at(600), closes: 10, day: 'Sat' }),
  event({ id: 'lj', start: at(610), closes: 60, day: 'Sat' }),
  event({ id: 'sp', day: null }),
  event({ id: 'e800', start: at(100), day: 'Fri' }),
]
const entry = (p: Partial<CheckInEntry>): CheckInEntry => ({
  id: 'x', eventId: 'e100', personId: 'x', name: '', detail: null, club: null, countryCode: 'NG', sex: null, photo: null, bib: null, scratched: false, mark: null, ...p,
})
const entries = [
  entry({ id: '1', personId: 'a', name: 'Ada OKAFOR', club: 'Lagos', detail: 'Lagos', bib: 12 }),
  entry({ id: '2', personId: 'a', name: 'Ada OKAFOR', club: 'Lagos', detail: 'Lagos', bib: 12, eventId: 'e800' }),
  entry({ id: '3', personId: 'b', name: 'Bísí ADÉBÁYỌ̀', club: 'Edo', detail: 'Edo', bib: 7, eventId: 'lj' }),
  entry({ id: '4', personId: 'c', name: 'Edo A', detail: 'Chi EZE, Ife OJO', eventId: 'sp' }),
]
const all: CheckInFilter = { search: '', day: '', club: '', sort: 'list' }
const found = (f: Partial<CheckInFilter>) => findEntries(entries, events, { ...all, ...f }).map((e) => e.id).join('')

describe('check-in', () => {
  it('opens and closes the given minutes before the start, as the database does', () => {
    const e = { start: at(600), opens: 60, closes: 15 }
    expect([539, 540, 584, 585, 700].map((m) => checkInState(e, at(m)))).toEqual(['early', 'open', 'open', 'closed', 'closed'])
    expect(checkInState({ ...e, opens: null }, 0)).toBe('open')
    expect(checkInState({ ...e, closes: null }, at(9999))).toBe('open')
    expect(checkInState({ ...e, opens: null, closes: null }, 0)).toBeNull()
    expect(checkInState({ ...e, start: null }, 0)).toBeNull()
  })
  it('finds a bib, a name without accents, a club or a runner, and filters', () => {
    expect(found({ search: '12' })).toBe('12')
    expect(found({ search: '1' })).toBe('')
    expect(found({ search: 'adebayo bisi' })).toBe('3')
    expect(found({ search: 'eze' })).toBe('4')
    expect(found({ day: 'Fri' })).toBe('2')
    expect(found({ club: 'Lagos' })).toBe('12')
    expect(found({})).toBe('1234')
  })
  it('sorts events by start or closing time, those without one last', () => {
    expect(sortEvents(events, 'start').map((e) => e.id)).toEqual(['e800', 'e100', 'lj', 'sp'])
    expect(sortEvents(events, 'close').map((e) => e.id)).toEqual(['lj', 'e100', 'sp', 'e800'])
  })
  it('lists each athlete once, their events in start order', () => {
    expect(byPerson(entries, events, 'list').map((p) => [p.id, p.entries.map((e) => e.eventId).join()])).toEqual([['b', 'lj'], ['a', 'e800,e100'], ['c', 'sp']])
    expect(byPerson(entries, events, 'start').map((p) => p.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('allRows', () => {
  it('asks again until a page is not full', async () => {
    const table = Array.from({ length: 2000 }, (_, i) => i)
    expect(await allRows(async (from, to) => ({ data: table.slice(from, to + 1), error: null }))).toEqual(table)
    await expect(allRows(async () => ({ data: null, error: 'x' }))).rejects.toThrow()
  })
})

describe('inChunks', () => {
  it('asks for a long list of ids in parts, and never passes a failed part off as empty', async () => {
    const ids = Array.from({ length: 1201 }, (_, i) => String(i))
    const asked: number[] = []
    expect(await inChunks(ids, async (part) => (asked.push(part.length), { data: part }))).toEqual(ids)
    expect(Math.max(...asked)).toBeLessThanOrEqual(150)
    expect(await inChunks([], async () => ({ data: null }))).toEqual([])
    await expect(inChunks(ids, async () => ({ data: null }))).rejects.toThrow()
  })
})
