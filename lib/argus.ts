// TimeTronics Argus files, following the client's own samples. Start lists go out as one .par file per race, tab
// separated: ID ("bib (lane)", or the bib in races without lanes), lane, name, information (we send the bib). Results
// come back as a .txt file per race: a title line carrying the race's file name and the wind, a header row, then
// place, lane, time, ID, name, information. Did-not-start and similar lines have no place and the status as the time.
// Results are turned into the same shape as a FinishLynx .lif file, so matching to the start list is shared.
import { parseWind } from '@/lib/results'
import type { LifFile, TimingRace } from '@/lib/timing'

const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim()

/** The race's file name: running order first (Argus lists files by name), then its name and event-round-heat key. */
export function argusFileName(race: TimingRace, order: number): string {
  const name = race.name.replace(/[\\/:*?"<>|[\]]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `${String(order).padStart(3, '0')} ${name} [${race.event}-${race.round}-${race.heat}].par`
}

/** One race's .par file. */
export function argusPar(race: TimingRace): string {
  return race.athletes
    .map((a) => {
      const bib = a.bib === null ? '' : String(a.bib)
      const id = race.usesLanes ? `${bib} (${a.position})`.trim() : bib
      const name = clean(`${a.lastName} ${a.firstName}`) + (a.club ? `  (${clean(a.club)})` : '')
      return [id, race.usesLanes ? a.position : '', name, bib].join('\t')
    })
    .map((l) => `${l}\n`)
    .join('')
}

/** Reads an Argus results .txt file. The race comes from the [event-round-heat] key in its title or file name. */
export function parseArgusTxt(text: string, fileName = ''): { ok: true; file: LifFile } | { ok: false; message: string } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  const title = lines[0] ?? ''
  const key = /\[(\d+)-(\d+)-(\d+)\]/.exec(title) ?? /\[(\d+)-(\d+)-(\d+)\]/.exec(fileName)
  if (!key) {
    return { ok: false, message: 'This file does not name an EdgeTime race. Were its start list files downloaded from EdgeTime?' }
  }
  const header = lines.findIndex((l) => /^place\tlane\ttime/i.test(l))
  if (header < 0) return { ok: false, message: 'No results table found. Is this an Argus results file?' }

  const windText = /^([+-]?\d+(?:[.,]\d+)?)\s*m\/s$/i.exec((title.split('\t')[1] ?? '').trim())?.[1]
  const wind = windText ? parseWind(windText) : null
  const results = lines.slice(header + 1).flatMap((l, i) => {
    if (!l.trim()) return []
    const [place = '', lane = '', time = '', id = '', name = ''] = l.split('\t').map((f) => f.trim())
    return [
      {
        line: header + i + 2,
        place: (place || time).toUpperCase(),
        id: /^(\d+)/.test(id) ? Number(/^(\d+)/.exec(id)![1]) : null,
        lane: /^\d+$/.test(lane) ? Number(lane) : null,
        lastName: name,
        firstName: '',
        affiliation: '',
        time,
      },
    ]
  })
  return {
    ok: true,
    file: {
      event: Number(key[1]),
      round: Number(key[2]),
      heat: Number(key[3]),
      name: title.split('\t')[0] ?? '',
      wind: wind && wind.ok ? wind.value : null,
      results,
    },
  }
}
