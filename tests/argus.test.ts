import { describe, expect, it } from 'vitest'
import { crc32 } from 'node:zlib'
import { argusFileName, argusPar, parseArgusTxt } from '@/lib/argus'
import { matchLif } from '@/lib/timing'
import { zip } from '@/lib/zip'

// Fictional athletes; the layout follows the client's Argus samples.
const race = {
  event: 4,
  round: 3,
  heat: 2,
  name: 'Men 100m Semifinal',
  usesLanes: true,
  athletes: [
    { bib: 12, lastName: 'Okon', firstName: 'Ade', club: 'Lagos Striders', position: 3 },
    { bib: null, lastName: 'Bello', firstName: 'Tunde', club: null, position: 4 },
  ],
}

const txt = (title: string, rows: string[]) =>
  [`${title},${title}\t+1.2 m/s\t3.71 M\t492 l/s\t03/12/2026 - 16:53:37`, 'Place\tLane\tTime\tID\tName\tInformation', ...rows].join('\r\n')

describe('Argus start lists', () => {
  it('writes one tab-separated line per athlete, like the client samples', () => {
    expect(argusPar(race)).toBe('12 (3)\t3\tOkon Ade  (Lagos Striders)\t12\n(4)\t4\tBello Tunde\t\n')
    expect(argusPar({ ...race, usesLanes: false })).toBe('12\t\tOkon Ade  (Lagos Striders)\t12\n\t\tBello Tunde\t\n')
  })

  it('names files in running order with the race key', () => {
    expect(argusFileName(race, 7)).toBe('007 Men 100m Semifinal [4-3-2].par')
    expect(argusFileName({ ...race, name: 'A/B: "x"' }, 1)).toBe('001 A B x [4-3-2].par')
  })
})

describe('Argus results', () => {
  const title = '007 Men 100m Semifinal [4-3-2]'

  it('reads places, times, statuses and wind, and matches by bib then lane', () => {
    const parsed = parseArgusTxt(txt(title, ['1\t4\t10.59\t\tBello Tunde\t', '\t3\tDNS\t12 (3)\tOkon Ade  (Lagos Striders)\t12']))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect([parsed.file.event, parsed.file.round, parsed.file.heat, parsed.file.wind]).toEqual([4, 3, 2, 1.2])
    const m = matchLif(
      parsed.file,
      [
        { entryId: 'a', bib: 12, position: 3, name: 'Ade Okon' },
        { entryId: 'b', bib: null, position: 4, name: 'Tunde Bello' },
      ],
      true,
    )
    expect(m.problems).toEqual([])
    expect(m.results.map((r) => [r.entryId, r.status, r.mark])).toEqual([
      ['b', 'ok', 10590],
      ['a', 'dns', null],
    ])
  })

  it('reads minutes in times, no wind, and races without lanes', () => {
    const parsed = parseArgusTxt(txt(title, ['1\t\t1:05.31\t12\tOkon Ade\t12']).replace('+1.2 m/s', 'N/A m/s'))
    expect(parsed.ok && parsed.file.wind).toBe(null)
    if (!parsed.ok) return
    const m = matchLif(parsed.file, [{ entryId: 'a', bib: 12, position: 1, name: 'Ade Okon' }], false)
    expect(m.results[0]?.mark).toBe(65310)
  })

  it('takes the race key from the file name when the title lacks it, and refuses files without one', () => {
    expect(parseArgusTxt(txt('Some race', ['1\t1\t10.00\t12\tX\t12']), '007 Men [4-3-2].txt').ok).toBe(true)
    expect(parseArgusTxt(txt('Some race', ['1\t1\t10.00\t12\tX\t12']), 'other.txt').ok).toBe(false)
    expect(parseArgusTxt('[4-3-2] but no table').ok).toBe(false)
  })
})

describe('zip', () => {
  it('stores each file with its name and checksum', () => {
    const data = Buffer.from('12 (3)\t3\tOkon Ade\t12\n')
    const out = zip([{ name: 'a.par', data }, { name: 'b.par', data }])
    expect(out.readUInt32LE(0)).toBe(0x04034b50)
    expect(out.readUInt32LE(14)).toBe(crc32(data))
    expect(out.subarray(30, 35).toString()).toBe('a.par')
    const end = out.length - 22
    expect(out.readUInt32LE(end)).toBe(0x06054b50)
    expect(out.readUInt16LE(end + 10)).toBe(2)
  })
})
