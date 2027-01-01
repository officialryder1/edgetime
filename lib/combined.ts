// The overall table of a decathlon or heptathlon, from public.combined_results (migration 20270215000100): one row for
// each athlete in each event, with the points and the total already worked out. Pure, so it is unit-tested.
import type { AthleteSex } from '@/lib/athletes'
import type { BoardRow } from '@/lib/results-board'
import type { ResultStatus } from '@/lib/results'

export type CombinedRow = {
  entry_id: string
  bib: number | null
  first_name: string
  last_name: string
  sex: AthleteSex | null
  country_code: string | null
  club: string | null
  part: number
  status: ResultStatus | null
  mark: number | null
  wind: number | null
  points: number | null
  total: number
  /** Null until the athlete has a first result. */
  overall: ResultStatus | null
  official: boolean
}

/** The totals as one heat of results, so the results board ranks and shows them like any other final. */
export function overallRows(rows: CombinedRow[]): BoardRow[] {
  return [...new Map(rows.map((r) => [r.entry_id, r])).values()].map((r, i) => ({
    heat_id: 'overall',
    heat_number: 1,
    lanes: null,
    heat_wind: null,
    official: r.official,
    corrected: false,
    official_at: null,
    entry_id: r.entry_id,
    position: i + 1,
    bib: r.bib,
    first_name: r.first_name,
    last_name: r.last_name,
    club: r.club,
    country_code: r.country_code,
    sex: r.sex,
    scratched: false,
    status: r.overall,
    mark: r.overall === 'ok' ? r.total : null,
    wind: null,
  }))
}

/** Where everyone stood after each event, by `entry:part`. The place waits until everyone still competing has a result in it. */
export function standingsAfter(rows: CombinedRow[]): Map<string, { total: number; place: number | null }> {
  const after = new Map<string, { total: number; place: number | null }>()
  let going = rows.map((r) => r.entry_id)
  const totals = new Map<string, number>()
  for (const part of [...new Set(rows.map((r) => r.part))].sort((a, b) => a - b)) {
    const here = rows.filter((r) => r.part === part && going.includes(r.entry_id))
    const done = here.filter((r) => r.status && r.status !== 'dns')
    for (const r of done) totals.set(r.entry_id, (totals.get(r.entry_id) ?? 0) + (r.points ?? 0))
    const complete = here.every((r) => r.status || r.overall === 'dnf' || r.overall === 'dns')
    for (const r of done) {
      const total = totals.get(r.entry_id)!
      after.set(`${r.entry_id}:${part}`, { total, place: complete ? 1 + done.filter((o) => totals.get(o.entry_id)! > total).length : null })
    }
    going = done.map((r) => r.entry_id)
  }
  return after
}
