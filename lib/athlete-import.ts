import { clubError } from '@/lib/clubs'
import { NAME_MAX, type AthleteSex } from '@/lib/athletes'
import { COUNTRY_CODE_SET, countryOptions } from '@/lib/orgs'

/** A spreadsheet saved as CSV; the same columns as `public/templates/athletes.csv`. */
export const IMPORT_MAX_ROWS = 500
export const IMPORT_MAX_BYTES = 512 * 1024

export type ImportedAthlete = {
  first_name: string
  last_name: string
  sex: AthleteSex
  date_of_birth: string | null
  /** Two-letter code, or null when the cell was empty. */
  country_code: string | null
  club: string | null
}

export type ImportProblem = { line: number; message: string }

/** RFC 4180 CSV: quoted fields with doubled quotes and line breaks inside, comma or semicolon (Excel in some locales). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.slice(0, src.search(/\r?\n|$/))
  const sep = firstLine.split(';').length > firstLine.split(',').length ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const endRow = () => {
    row.push(field)
    rows.push(row)
    row = []
    field = ''
  }
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === sep) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      endRow()
    } else field += ch
  }
  if (field !== '' || row.length) endRow()
  return rows
}

const HEADERS: Record<string, keyof ImportedAthlete> = {
  firstname: 'first_name', first: 'first_name', givenname: 'first_name',
  lastname: 'last_name', last: 'last_name', surname: 'last_name', familyname: 'last_name',
  sex: 'sex', gender: 'sex', category: 'sex',
  dateofbirth: 'date_of_birth', dob: 'date_of_birth', birthdate: 'date_of_birth', born: 'date_of_birth',
  country: 'country_code', countrycode: 'country_code', nationality: 'country_code', nat: 'country_code',
  club: 'club', school: 'club', team: 'club', clubschool: 'club',
}
const SEX: Record<string, AthleteSex> = { f: 'female', female: 'female', w: 'female', women: 'female', woman: 'female', girl: 'female', m: 'male', male: 'male', men: 'male', man: 'male', boy: 'male' }

let countryByName: Map<string, string> | undefined
function country(raw: string): string | null | undefined {
  const v = raw.trim()
  if (!v) return null
  if (COUNTRY_CODE_SET.has(v.toUpperCase())) return v.toUpperCase()
  countryByName ??= new Map(countryOptions().map((c) => [c.name.toLowerCase(), c.code]))
  return countryByName.get(v.toLowerCase()) ?? undefined
}

/** YYYY-MM-DD, or day/month/year as written in Nigeria (12/03/2010, 12-03-2010, 12.3.2010). */
export function readDate(raw: string): string | undefined {
  const v = raw.trim()
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v) ?? /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v)
  if (!m) return undefined
  const [y, mo, d] = v.includes('-') && m[1]!.length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]]
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)))
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) return undefined
  return date.toISOString().slice(0, 10)
}

/**
 * Reads athletes from a parsed CSV whose first row names the columns. Every problem is reported with the
 * spreadsheet's line number; callers save nothing unless the list of problems is empty.
 */
export function readAthletes(rows: string[][], opts: { today: string; requireDateOfBirth: boolean }) {
  const problems: ImportProblem[] = []
  const athletes: ImportedAthlete[] = []
  const header = (rows[0] ?? []).map((h) => HEADERS[h.toLowerCase().replace(/[^a-z]/g, '')])
  const needed: (keyof ImportedAthlete)[] = ['first_name', 'last_name', 'sex', ...(opts.requireDateOfBirth ? (['date_of_birth'] as const) : [])]
  for (const need of needed) {
    if (!header.includes(need)) problems.push({ line: 1, message: `The first row needs a "${need}" column. Start from the template.` })
  }
  if (problems.length) return { athletes, problems }

  const body = rows.slice(1)
  if (body.filter((r) => r.some((c) => c.trim())).length > IMPORT_MAX_ROWS) {
    return { athletes, problems: [{ line: 1, message: `Import at most ${IMPORT_MAX_ROWS} athletes at a time.` }] }
  }
  const seen = new Set<string>()
  body.forEach((cells, i) => {
    const line = i + 2
    if (!cells.some((c) => c.trim())) return
    const get = (k: keyof ImportedAthlete) => (cells[header.indexOf(k)] ?? '').trim().replace(/\s+/g, ' ')
    const say = (message: string) => problems.push({ line, message })
    const first = get('first_name')
    const last = get('last_name')
    if (!first || !last) return say('First and last name are both needed.')
    if (first.length > NAME_MAX || last.length > NAME_MAX) return say(`Names can be at most ${NAME_MAX} characters.`)
    const sex = SEX[get('sex').toLowerCase()]
    if (!sex) return say(`Sex "${get('sex')}" is not F or M.`)
    const dobRaw = get('date_of_birth')
    const dob = dobRaw ? readDate(dobRaw) : null
    if (dob === undefined) return say(`Date of birth "${dobRaw}" is not a date like 25/03/2010.`)
    if (dob && (dob < '1900-01-01' || dob > opts.today)) return say('The date of birth must be in the past.')
    if (!dob && opts.requireDateOfBirth) return say('The date of birth is needed.')
    const cc = header.includes('country_code') ? country(get('country_code')) : null
    if (cc === undefined) return say(`Country "${get('country_code')}" is not recognised. Use a code like NG or a name like Ghana.`)
    const club = get('club') || null
    if (club && clubError(club)) return say(`Club "${club}": ${clubError(club)}`)
    const key = athleteKey({ first_name: first, last_name: last, date_of_birth: dob })
    if (seen.has(key)) return say(`${first} ${last} is in the file twice.`)
    seen.add(key)
    athletes.push({ first_name: first, last_name: last, sex, date_of_birth: dob, country_code: cc, club })
  })
  if (!athletes.length && !problems.length) problems.push({ line: 2, message: 'The file has no athletes under the column names.' })
  return { athletes, problems }
}

/** Same person: same name (any case) and date of birth. Used to skip athletes already on the list. */
export const athleteKey = (a: { first_name: string; last_name: string; date_of_birth: string | null }) =>
  `${a.first_name.toLowerCase()}|${a.last_name.toLowerCase()}|${a.date_of_birth ?? ''}`

/** What an import action returns to its form. */
export type ImportState = { status: 'idle' | 'error' | 'success'; message?: string; problems?: ImportProblem[] }

/** Reads the uploaded file field `file`; refuses anything that is not a small text file. */
export async function readUpload(form: FormData, opts: { today: string; requireDateOfBirth: boolean }) {
  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose a CSV file first.' } as const
  if (file.size > IMPORT_MAX_BYTES) return { error: 'The file is too big. Import at most 500 athletes at a time.' } as const
  if (!/\.(csv|txt)$/i.test(file.name)) return { error: 'Save the spreadsheet as CSV (File, Save as, CSV) and choose that file.' } as const
  const text = await file.text()
  if (text.includes('\u0000')) return { error: 'That is not a CSV file. Save the spreadsheet as CSV and try again.' } as const
  return readAthletes(parseCsv(text), opts)
}
