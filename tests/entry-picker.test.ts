import { describe, expect, it } from 'vitest'
import { pickerAthletes, type ListedAthlete, type Registered } from '@/lib/entry-picker'

const details = (last_name: string, sex: 'female' | 'male' = 'female', club: string | null = null) => ({ first_name: 'Test', last_name, sex, date_of_birth: '2008-01-01', club, country_code: 'NG' })
const listed = (id: string, last: string, more: Partial<ListedAthlete> = {}): ListedAthlete => ({ id, user_id: null, managed_athlete_id: null, ...details(last), ...more })
const asked = (key: string, last: string, askedEvent: boolean, club: string | null = null): Registered => ({ key, askedEvent, details: details(last, 'female', club) })
const pick = (l: ListedAthlete[], r: Registered[], here: string[] = [], meet: string[] = []) =>
  pickerAthletes({ listed: l, registered: r, enteredHere: new Set(here), enteredInMeet: new Set(meet), fits: (a) => a.sex === 'female' })

describe('who can be added to an event', () => {
  it('puts those who registered for the event first, then the meet, then everyone else', () => {
    const out = pick([listed('1', 'Able'), listed('2', 'Baker')], [asked('managed:m1', 'Yusuf', true), asked('account:u1', 'Musa', false)], [], ['2'])
    expect(out.map((a) => [a.value, a.group])).toEqual([['managed:m1', 'event'], ['2', 'meet'], ['account:u1', 'meet'], ['1', 'others']])
  })

  it('shows a registered athlete who is already on the list once, with the club their coach typed', () => {
    const out = pick([listed('1', 'Eze', { managed_athlete_id: 'm1' })], [asked('managed:m1', 'Eze', false, 'Kings College'), { key: 'managed:m1', askedEvent: true, details: null }])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ value: '1', group: 'event', club: 'Kings College' })
  })

  it('leaves out those already entered or who do not fit', () => {
    const out = pick([listed('1', 'Eze', { user_id: 'u1' }), listed('2', 'Obi', { sex: 'male' })], [asked('account:u1', 'Eze', true)], ['1'])
    expect(out).toEqual([])
  })
})
