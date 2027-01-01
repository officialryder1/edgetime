import { describe, expect, it } from 'vitest'
import {
  changedColumns,
  type CompetitionInput,
  competitionInput,
  dayParts,
  localToUtc,
  registrationWindow,
  utcToLocal,
  validateCompetition,
  zoneName,
} from '@/lib/competitions'

const base: CompetitionInput = {
  profile: 'track_and_field',
  name: 'Lagos Open 2027',
  searchNames: '',
  level: 'state',
  startDate: '2027-03-06',
  startTime: '09:00',
  endDate: '2027-03-07',
  endTime: '18:00',
  timezone: 'Africa/Lagos',
  venue: 'Teslim Balogun Stadium',
  streetAddress: '',
  postalCode: '',
  city: 'Lagos',
  region: 'Lagos',
  country: 'NG',
  about: '',
  contactEmail: '',
  contactPhone: '',
  closeDate: '',
  closeTime: '',
  registrationOpen: 'on',
  streamUrl: '',
  sponsorName: '',
  sponsorUrl: '',
  sponsorAbout: '',
  sponsorEmail: '',
  sponsorPhone: '',
  sponsorFacebook: '',
  sponsorX: '',
  sponsorInstagram: '',
  sponsorLinkedin: '',
  hideScratched: '',
  ageCounted: '',
  setting: '',
  ageDate: '',
}

describe('public page extras', () => {
  it('keeps sponsor details and refuses a link on the wrong platform', () => {
    const ok = validateCompetition({
      ...base,
      sponsorAbout: 'Makes cereal.',
      sponsorEmail: 'hello@example.com',
      sponsorPhone: '+234 803 000 0000',
      sponsorFacebook: 'https://www.facebook.com/example',
      sponsorX: 'https://twitter.com/example',
      sponsorInstagram: 'https://instagram.com/example',
      sponsorLinkedin: 'https://ng.linkedin.com/company/example',
    })
    expect(ok.ok && ok.row).toMatchObject({ sponsor_about: 'Makes cereal.', sponsor_x: 'https://twitter.com/example', sponsor_linkedin: 'https://ng.linkedin.com/company/example' })
    const bad = validateCompetition({ ...base, sponsorEmail: 'nope', sponsorInstagram: 'https://www.facebook.com/example', sponsorX: 'http://x.com/a', sponsorFacebook: 'https://evilfacebook.com/x' })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(Object.keys(bad.fieldErrors).sort()).toEqual(['sponsorEmail', 'sponsorFacebook', 'sponsorInstagram', 'sponsorX'])
  })

  it('takes https links and the hide-scratched box', () => {
    const r = validateCompetition({ ...base, streamUrl: 'https://youtu.be/abc', sponsorName: 'Acme', sponsorUrl: 'https://acme.ng', hideScratched: 'on' })
    expect(r.ok && r.row).toMatchObject({ stream_url: 'https://youtu.be/abc', sponsor_url: 'https://acme.ng', hide_scratched: true })
  })

  it('refuses links that are not https', () => {
    for (const bad of ['http://acme.ng', 'javascript:alert(1)', 'acme.ng', 'https://a b']) {
      const r = validateCompetition({ ...base, streamUrl: bad, sponsorUrl: bad })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(Object.keys(r.fieldErrors).sort()).toEqual(['sponsorUrl', 'streamUrl'])
    }
  })
})

describe('age date', () => {
  it('defaults to 31 December and keeps a chosen date only for "a date you choose"', () => {
    expect(validateCompetition({ ...base, profile: 'track_and_field', setting: 'indoor' })).toMatchObject({ ok: true, row: { indoor: true } })
    expect(validateCompetition({ ...base, profile: 'road_race', setting: 'indoor' })).toMatchObject({ ok: true, row: { indoor: false } })
    expect(validateCompetition(base)).toMatchObject({ ok: true, row: { age_counted: 'year_end', age_date: null } })
    expect(validateCompetition({ ...base, ageCounted: 'first_day', ageDate: '2027-01-01' })).toMatchObject({ ok: true, row: { age_counted: 'first_day', age_date: null } })
    expect(validateCompetition({ ...base, ageCounted: 'date', ageDate: '2027-01-01' })).toMatchObject({ ok: true, row: { age_counted: 'date', age_date: '2027-01-01' } })
  })
  it('needs the date, and only known rules', () => {
    expect(validateCompetition({ ...base, ageCounted: 'date' })).toMatchObject({ ok: false, fieldErrors: { ageDate: expect.any(String) } })
    expect(validateCompetition({ ...base, ageCounted: 'birthday' })).toMatchObject({ ok: false, fieldErrors: { ageCounted: expect.any(String) } })
  })
})

describe('venue local time', () => {
  it('converts Lagos wall-clock time to UTC (UTC+1, no daylight saving)', () => {
    expect(localToUtc('2027-03-06', '09:00', 'Africa/Lagos')?.toISOString()).toBe('2027-03-06T08:00:00.000Z')
  })

  it('handles zones with daylight saving on both sides of the change', () => {
    expect(localToUtc('2027-01-15', '12:00', 'Europe/London')?.toISOString()).toBe('2027-01-15T12:00:00.000Z')
    expect(localToUtc('2027-07-15', '12:00', 'Europe/London')?.toISOString()).toBe('2027-07-15T11:00:00.000Z')
  })

  it('round-trips back to the fields the organizer typed', () => {
    const iso = localToUtc('2027-12-31', '23:30', 'Africa/Lagos')!.toISOString()
    expect(iso).toBe('2027-12-31T22:30:00.000Z')
    expect(utcToLocal(iso, 'Africa/Lagos')).toEqual({ date: '2027-12-31', time: '23:30' })
  })

  it('refuses impossible dates, times and zones', () => {
    expect(localToUtc('2027-02-30', '09:00', 'Africa/Lagos')).toBeNull()
    expect(localToUtc('2027-03-06', '25:00', 'Africa/Lagos')).toBeNull()
    expect(localToUtc('06/03/2027', '09:00', 'Africa/Lagos')).toBeNull()
    expect(localToUtc('2027-03-06', '09:00', 'Mars/Olympus')).toBeNull()
  })

  it('shows days in the venue zone, not the server zone', () => {
    // 23:30 UTC on the 5th is already 00:30 on the 6th in Lagos.
    expect(dayParts('2027-03-05T23:30:00Z', 'Africa/Lagos')).toEqual({ day: '6', weekday: 'Sat' })
    expect(zoneName('Africa/Lagos')).toBe('Lagos time')
  })
})

describe('competition validation', () => {
  it('accepts a complete competition and stores UTC instants', () => {
    const r = validateCompetition(base)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.row.starts_at).toBe('2027-03-06T08:00:00.000Z')
      expect(r.row.ends_at).toBe('2027-03-07T17:00:00.000Z')
      expect(r.row.about).toBeNull()
    }
  })

  it('keeps registration open until the start, or closes it before', () => {
    const open = validateCompetition(base)
    expect(open.ok && open.row.entries_close_at).toBe(null)
    const closes = validateCompetition({ ...base, closeDate: '2027-03-01', closeTime: '' })
    expect(closes.ok && closes.row.entries_close_at).toBe('2027-03-01T22:59:00.000Z')
    const late = validateCompetition({ ...base, closeDate: '2027-03-07', closeTime: '10:00' })
    expect(!late.ok && late.fieldErrors.closeDate).toBe('Registration must close before the competition starts.')
  })

  it('uses the start day when the finish day is left empty', () => {
    const r = validateCompetition({ ...base, endDate: '' })
    expect(r.ok && r.row.ends_at).toBe('2027-03-06T17:00:00.000Z')
  })

  it('reports each problem against its field', () => {
    const r = validateCompetition({
      ...base,
      profile: 'chess',
      name: 'x',
      level: '',
      endDate: '2027-03-01',
      country: 'XX',
      contactEmail: 'not-an-email',
      contactPhone: 'call me',
    })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(Object.keys(r.fieldErrors).sort()).toEqual(
        ['contactEmail', 'contactPhone', 'country', 'endDate', 'level', 'name', 'profile'].sort(),
      )
      expect(r.fieldErrors.endDate).toMatch(/finish after it starts/)
    }
  })
})

describe('the Details page', () => {
  const row = (over: Partial<CompetitionInput> = {}) => {
    const r = validateCompetition({ ...base, ...over })
    if (!r.ok) throw new Error('fixture')
    return r.row
  }

  it('reads a saved meet back into the same answers', () => {
    const saved = row({ closeDate: '2027-03-01', closeTime: '20:00', sponsorName: 'Acme', hideScratched: 'on' })
    expect(competitionInput(saved)).toMatchObject({ startDate: '2027-03-06', startTime: '09:00', closeDate: '2027-03-01', closeTime: '20:00', sponsorName: 'Acme', hideScratched: 'on', about: '' })
    expect(changedColumns(saved, row(competitionInput(saved)))).toEqual({})
  })

  it('writes only what changed, however the database spells the time', () => {
    const saved = row()
    const asStored = { ...saved, starts_at: saved.starts_at.replace('.000Z', '+00:00') }
    expect(changedColumns(asStored, row({ city: 'Ibadan' }))).toEqual({ city: 'Ibadan' })
    expect(Object.keys(changedColumns(asStored, row({ startTime: '08:00' })))).toEqual(['starts_at'])
  })

  it('keeps other search names one per line', () => {
    expect(row({ searchNames: '  LO   2027 \r\n\r\nLagos meet\n' }).search_names).toBe('LO 2027\nLagos meet')
    expect(row().search_names).toBeNull()
  })

  it('closes registration when it is switched off, whatever the day', () => {
    const meet = { status: 'published', registration_open: true, entries_close_at: null, starts_at: '2027-03-06T08:00:00Z' }
    const before = new Date('2027-03-01T00:00:00Z')
    expect(registrationWindow(meet, before)).toMatchObject({ open: true, closedText: null })
    expect(registrationWindow({ ...meet, registration_open: false }, before)).toMatchObject({ open: false, closedText: expect.stringContaining('switched off') })
    expect(registrationWindow(meet, new Date('2027-03-06T08:00:00Z')).open).toBe(false)
    expect(registrationWindow({ ...meet, status: 'draft' }, before).open).toBe(false)
  })

  it('keeps the clock times when the time zone changes', () => {
    const moved = row({ ...competitionInput(row()), timezone: 'Europe/London' })
    expect(competitionInput(moved)).toMatchObject({ startDate: '2027-03-06', startTime: '09:00' })
  })
})
