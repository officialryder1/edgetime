import { describe, expect, it } from 'vitest'
import { keepJudgments, lynxEvt, lynxPpl, lynxSch, matchLif, parseCsv, parseLif, raceName, readLifLine, type LifLine } from '@/lib/timing'

const race = {
  event: 3,
  round: 1,
  heat: 2,
  name: 'Women 100m Heats',
  usesLanes: true,
  athletes: [
    { bib: 104, lastName: 'Aigbe', firstName: 'Ruth', club: null, position: 4 },
    { bib: null, lastName: "O'Neil, Jr", firstName: 'Ese', club: 'Edo "Track" Academy', position: 5 },
  ],
}

describe('FinishLynx start lists', () => {
  it('writes lynx.evt as an event line then athlete lines', () => {
    expect(lynxEvt([race])).toBe('3,1,2,Women 100m Heats\r\n,104,4,Aigbe,Ruth,\r\n,0,5,"O\'Neil, Jr",Ese,"Edo ""Track"" Academy"\r\n')
  })

  it('gives lane 0 in races without lanes', () => {
    expect(lynxEvt([{ ...race, usesLanes: false, athletes: [race.athletes[0]!] }])).toBe('3,1,2,Women 100m Heats\r\n,104,0,Aigbe,Ruth,\r\n')
  })

  it('writes lynx.ppl for athletes with a bib, once each', () => {
    expect(lynxPpl([race.athletes[1]!, race.athletes[0]!, race.athletes[0]!])).toBe('104,Aigbe,Ruth,\r\n')
  })

  it('writes lynx.sch in the given order', () => {
    expect(lynxSch([{ event: 3, round: 1, heat: 1 }, { event: 1, round: 4, heat: 1 }])).toBe('3,1,1\r\n1,4,1\r\n')
  })

  it('keeps race names within 31 characters', () => {
    expect(raceName({ sex: 'Women', event: '4 × 100m relay', ageGroup: 'Under 20', round: 'Semifinals' }).length).toBeLessThanOrEqual(31)
  })
})

describe('reading .lif results', () => {
  const lif = '3,1,2,Women 100m Heats,+1.2,m/s\r\n1,104,4,Aigbe,Ruth,,11.42\r\n2,,5,Osagie,Ese,Edo Track Academy,11.587\r\nDNS,0,6,Igbinedion,Amara,,\r\n'

  it('reads the header and lines', () => {
    const r = parseLif(lif)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.file).toMatchObject({ event: 3, round: 1, heat: 2, wind: 1.2 })
    expect(r.file.results).toHaveLength(3)
    expect(r.file.results[1]).toMatchObject({ place: '2', id: null, lane: 5, lastName: 'Osagie', time: '11.587' })
  })

  it('ignores a wind field it cannot read', () => {
    const r = parseLif('3,1,2,Women 100m,NWI\n1,104,4,Aigbe,Ruth,,11.42\n')
    expect(r.ok && r.file.wind).toBeNull()
  })

  it('refuses a file without event, round and heat', () => {
    expect(parseLif('Place,ID,Lane\n1,104,4\n').ok).toBe(false)
  })

  it('reads quoted fields and a byte-order mark', () => {
    expect(parseCsv('﻿a,"b, c","d ""e"""\n\n1,2\n')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2']])
  })

  it('turns places and statuses into results', () => {
    const l = (place: string, time = ''): LifLine => ({ line: 2, place, id: 1, lane: 1, lastName: '', firstName: '', affiliation: '', time })
    expect(readLifLine(l('1', '10.234'))).toEqual({ ok: true, status: 'ok', mark: 10234 })
    expect(readLifLine(l('3', '1:52.34'))).toEqual({ ok: true, status: 'ok', mark: 112340 })
    expect(readLifLine(l('DNF'))).toEqual({ ok: true, status: 'dnf', mark: null })
    expect(readLifLine(l('FS'))).toEqual({ ok: true, status: 'dq', mark: null })
    expect(readLifLine(l('SC'))).toEqual({ ok: true, status: 'dns', mark: null })
    expect(readLifLine(l('1', '')).ok).toBe(false)
    expect(readLifLine(l('ADV')).ok).toBe(false)
  })
})

describe('matching .lif results to the start list', () => {
  const startList = [
    { entryId: 'e1', bib: 104, position: 4, name: 'AIGBE, Ruth' },
    { entryId: 'e2', bib: null, position: 5, name: 'OSAGIE, Ese' },
    { entryId: 'e3', bib: 102, position: 6, name: 'IGBINEDION, Amara' },
  ]
  const file = (body: string) => {
    const r = parseLif(`3,1,2,Women 100m\n${body}`)
    if (!r.ok) throw new Error(r.message)
    return r.file
  }

  it('matches by ID, then by lane', () => {
    const m = matchLif(file('1,104,4,Aigbe,Ruth,,11.42\n2,0,5,Osagie,Ese,,11.59\n'), startList, true)
    expect(m.problems).toEqual([])
    expect(m.results.map((r) => [r.entryId, r.mark])).toEqual([['e1', 11420], ['e2', 11590]])
    expect(m.missing).toEqual(['IGBINEDION, Amara'])
  })

  it('does not match by lane in races without lanes', () => {
    expect(matchLif(file('1,0,5,Osagie,Ese,,4:31.20\n'), startList, false).problems).toHaveLength(1)
  })

  it('flags lines that match nobody or the same athlete twice', () => {
    const m = matchLif(file('1,999,1,X,Y,,11.00\n2,104,4,Aigbe,Ruth,,11.42\n3,0,4,Aigbe,Ruth,,11.50\n'), startList, true)
    expect(m.problems).toHaveLength(2)
    expect(m.results).toHaveLength(1)
  })

  it('warns when the lane differs from the start list but trusts the ID', () => {
    const m = matchLif(file('1,104,7,Aigbe,Ruth,,11.42\n'), startList, true)
    expect(m.problems).toEqual([])
    expect(m.warnings).toHaveLength(1)
    expect(m.results[0]?.entryId).toBe('e1')
  })
})

describe('bringing a file in again', () => {
  it('keeps a DQ given by hand, and notes', () => {
    const line = (entryId: string, mark: number | null, status: 'ok' | 'dq' = 'ok') => ({ entryId, name: entryId, status, mark, line: 2 })
    const saved = [
      { heatId: 'h1', entryId: 'dq', status: 'dq' as const, note: 'Lane infringement' },
      { heatId: 'h1', entryId: 'both', status: 'dq' as const, note: 'False start' },
      { heatId: 'h1', entryId: 'noted', status: 'ok' as const, note: 'Yellow card' },
      { heatId: 'h2', entryId: 'new', status: 'dq' as const, note: 'Another race' },
    ]
    const { results, kept } = keepJudgments('h1', [line('dq', 11000), line('both', null, 'dq'), line('noted', 11100), line('new', 11200)], saved)
    expect(kept).toEqual(['dq'])
    expect(results.map((r) => [r.entryId, r.status, r.note])).toEqual([['both', 'dq', 'False start'], ['noted', 'ok', 'Yellow card'], ['new', 'ok', null]])
  })
})
