// FinishLynx files. Start lists go out as lynx.evt (races and who is in them), lynx.ppl (people) and lynx.sch (running
// order); results come back as one .lif file per race. Layouts follow the FinishLynx manual ("Database Files") for
// the files we write; the .lif result line follows the layout meet software reads (place, ID, lane, last name, first
// name, affiliation, time, ...). The .lif header is only documented as starting with event, round and heat, so wind is
// read when field 5 looks like a wind reading and is always shown to the official before anything is saved.
import { parseMark, parseWind, type ResultStatus } from '@/lib/results'
import type { RoundKind } from '@/lib/events'

/** Round numbers in the files, fixed by round kind so they never shift when a round is added. The first event of a decathlon is 11, the second 12. */
export const ROUND_NUMBER: Record<RoundKind, number> = {
  heat: 1,
  quarterfinal: 2,
  semifinal: 3,
  final: 4,
  final_b: 5,
  qualification: 6,
  part: 10,
}

const TEXT_MAX = 31
const AFFILIATION_MAX = 63

/** One CSV field: no line breaks, cut to the FinishLynx limit, quoted when it holds a comma or a quote. */
function field(value: string | number | null | undefined, max = TEXT_MAX): string {
  if (value === null || value === undefined) return ''
  const text = String(value).replace(/[\r\n]+/g, ' ').trim().slice(0, max)
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const lines = (rows: string[]) => rows.map((r) => `${r}\r\n`).join('')

export type TimingAthlete = { bib: number | null; lastName: string; firstName: string; club: string | null; team?: boolean }
export type TimingRace = {
  event: number
  round: number
  heat: number
  name: string
  /** Lanes in lane races; in other races the start order, which FinishLynx is not told (lane 0). */
  usesLanes: boolean
  athletes: (TimingAthlete & { position: number })[]
}

/** lynx.evt: an event line per race, then a line per athlete starting with a comma (ID, lane, names, affiliation). */
export function lynxEvt(races: TimingRace[]): string {
  const rows: string[] = []
  for (const r of races) {
    rows.push([r.event, r.round, r.heat, field(r.name)].join(','))
    for (const a of r.athletes) {
      rows.push(['', a.bib ?? 0, r.usesLanes ? a.position : 0, field(a.lastName), field(a.firstName), field(a.club, AFFILIATION_MAX)].join(','))
    }
  }
  return lines(rows)
}

/** lynx.ppl: ID, last name, first name, affiliation. Only athletes with a bib have an ID. */
export function lynxPpl(athletes: TimingAthlete[]): string {
  const seen = new Set<number>()
  const rows: string[] = []
  for (const a of [...athletes].sort((x, y) => (x.bib ?? 0) - (y.bib ?? 0))) {
    if (a.bib === null || seen.has(a.bib)) continue
    seen.add(a.bib)
    rows.push([a.bib, field(a.lastName), field(a.firstName), field(a.club, AFFILIATION_MAX)].join(','))
  }
  return lines(rows)
}

/** lynx.sch: event, round, heat, in running order. */
export function lynxSch(races: Pick<TimingRace, 'event' | 'round' | 'heat'>[]): string {
  return lines(races.map((r) => `${r.event},${r.round},${r.heat}`))
}

/** A race's name for FinishLynx: short, no commas needed. */
export function raceName(parts: { sex: string; event: string; ageGroup: string | null; round: string }): string {
  return [parts.sex, parts.event, parts.ageGroup, parts.round].filter(Boolean).join(' ').slice(0, TEXT_MAX)
}

/** Splits CSV text into rows of fields, honouring quotes. Strips a byte-order mark and ignores blank lines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let quoted = false
  const src = text.replace(/^﻿/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cur)
      cur = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cur)
      if (row.some((f) => f.trim() !== '')) rows.push(row)
      row = []
      cur = ''
    } else cur += ch
  }
  row.push(cur)
  if (row.some((f) => f.trim() !== '')) rows.push(row)
  return rows.map((r) => r.map((f) => f.trim()))
}

export type LifLine = {
  line: number
  place: string
  id: number | null
  lane: number | null
  lastName: string
  firstName: string
  affiliation: string
  time: string
}

export type LifFile = {
  event: number
  round: number
  heat: number
  name: string
  /** Wind in m/s if the header carries a readable one, else null. */
  wind: number | null
  results: LifLine[]
}

const whole = (s: string | undefined) => (s !== undefined && /^\d+$/.test(s) ? Number(s) : null)

/** Reads a .lif file. Returns an error message when it does not look like one. */
export function parseLif(text: string): { ok: true; file: LifFile } | { ok: false; message: string } {
  const rows = parseCsv(text)
  const header = rows[0]
  const event = whole(header?.[0])
  const round = whole(header?.[1])
  const heat = whole(header?.[2])
  if (!header || event === null || round === null || heat === null) {
    return { ok: false, message: 'The first line should start with the event, round and heat numbers. Is this a FinishLynx .lif file?' }
  }
  const w = header[4] ? parseWind(header[4]) : null
  const results = rows.slice(1).map((r, i) => ({
    line: i + 2,
    place: (r[0] ?? '').toUpperCase(),
    id: whole(r[1]),
    lane: whole(r[2]),
    lastName: r[3] ?? '',
    firstName: r[4] ?? '',
    affiliation: r[5] ?? '',
    time: r[6] ?? '',
  }))
  return { ok: true, file: { event, round, heat, name: header[3] ?? '', wind: w && w.ok ? w.value : null, results } }
}

/**
 * What a .lif line means. A number in the place column is a finisher with a time; DNS, DNF and DQ are kept; a false
 * start (FS) is a disqualification. SC (scratched) counts as did not start. Anything else is left for the official.
 */
export function readLifLine(l: LifLine): { ok: true; status: ResultStatus; mark: number | null } | { ok: false; message: string } {
  if (/^\d+$/.test(l.place)) {
    const m = parseMark(l.time, 'time')
    return m.ok ? { ok: true, status: 'ok', mark: m.value } : { ok: false, message: `Line ${l.line}: the time “${l.time}” could not be read.` }
  }
  const status = ({ DNS: 'dns', SC: 'dns', DNF: 'dnf', DQ: 'dq', FS: 'dq' } as const)[l.place as 'DNS']
  if (status) return { ok: true, status, mark: null }
  return { ok: false, message: `Line ${l.line}: “${l.place || 'an empty place'}” is not a place or a status EdgeTime knows.` }
}

/** What is saved now for athletes the timing file cannot know about: a disqualification, or a note. */
export type SavedJudgment = { heatId: string; entryId: string; status: ResultStatus; note: string | null }

/**
 * The file's results as they may be saved: a saved disqualification stands even if the file has a time (referees decide
 * those after the race), and saved notes are kept. Only those of this heat count: an athlete can be in several races.
 */
export function keepJudgments(heatId: string, results: MatchedResult[], saved: SavedJudgment[]): { results: (MatchedResult & { note: string | null })[]; kept: string[] } {
  const now = new Map(saved.filter((s) => s.heatId === heatId).map((s) => [s.entryId, s]))
  const stands = (r: MatchedResult) => now.get(r.entryId)?.status === 'dq' && r.status !== 'dq'
  return {
    results: results.filter((r) => !stands(r)).map((r) => ({ ...r, note: now.get(r.entryId)?.note ?? null })),
    kept: results.filter(stands).map((r) => r.name),
  }
}

export type StartListPlace = { entryId: string; bib: number | null; position: number; name: string }
export type MatchedResult = { entryId: string; name: string; status: ResultStatus; mark: number | null; line: number }

/**
 * Matches a .lif file to a heat's start list: by ID (the bib) first, then by lane in lane races. Every line must find
 * exactly one athlete, and no athlete may be matched twice; otherwise nothing from the file is saved. A lane that
 * differs from the start list is only a warning: the ID decides.
 */
export function matchLif(
  file: LifFile,
  startList: StartListPlace[],
  usesLanes: boolean,
): { results: MatchedResult[]; problems: string[]; warnings: string[]; missing: string[] } {
  const problems: string[] = []
  const warnings: string[] = []
  const results: MatchedResult[] = []
  const used = new Set<string>()
  for (const l of file.results) {
    const read = readLifLine(l)
    if (!read.ok) {
      problems.push(read.message)
      continue
    }
    const byId = l.id ? startList.find((s) => s.bib === l.id) : undefined
    const byLane = !byId && usesLanes && l.lane ? startList.find((s) => s.position === l.lane) : undefined
    const who = byId ?? byLane
    const label = [l.id ? `ID ${l.id}` : null, l.lane ? `lane ${l.lane}` : null, `${l.lastName} ${l.firstName}`.trim() || null]
      .filter(Boolean)
      .join(', ')
    if (!who) {
      problems.push(`Line ${l.line} (${label}) matches nobody on this start list.`)
      continue
    }
    if (used.has(who.entryId)) {
      problems.push(`Line ${l.line} (${label}) matches ${who.name}, who already has a line in this file.`)
      continue
    }
    if (byId && usesLanes && l.lane && l.lane !== who.position) {
      warnings.push(`${who.name} (ID ${l.id}) is in lane ${l.lane} in the file but lane ${who.position} on the start list.`)
    }
    used.add(who.entryId)
    results.push({ entryId: who.entryId, name: who.name, status: read.status, mark: read.mark, line: l.line })
  }
  const missing = startList.filter((s) => !used.has(s.entryId)).map((s) => s.name)
  return { results, problems, warnings, missing }
}
