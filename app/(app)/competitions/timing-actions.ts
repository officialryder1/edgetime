'use server'

// Bringing timing results in (FinishLynx .lif or Argus .txt). Step one reads the .lif files and shows what they would change; step two saves the
// files the official confirmed, matching them again against the start lists as they are at that moment.
import { revalidatePath } from 'next/cache'
import { loadCompetition } from '@/lib/competition-access'
import { formatMark, formatWind, STATUS_LABEL, type ResultStatus } from '@/lib/results'
import { parseArgusTxt } from '@/lib/argus'
import { allRows } from '@/lib/all-rows'
import { keepJudgments, matchLif, parseLif, type SavedJudgment } from '@/lib/timing'
import { loadTimingRaces, raceKey, type CompetitionRace } from '@/lib/timing-races'
import { UUID } from '@/lib/auth/validation'

// Server actions accept about 1 MB per request; a .lif file is a few kilobytes.
const MAX_FILES = 40
const MAX_BYTES = 64 * 1024
const MAX_TOTAL = 700 * 1024

export type LifPreview = {
  fileName: string
  /** The race it belongs to, when found. */
  race: { title: string; official: boolean } | null
  wind: string | null
  rows: { name: string; result: string }[]
  problems: string[]
  warnings: string[]
  missing: string[]
  canSave: boolean
}

export type TimingImportState =
  | { step: 'idle'; message?: string }
  | { step: 'preview'; previews: LifPreview[]; files: { name: string; text: string }[]; needsReason: boolean; message?: string }
  | { step: 'saved'; lines: { fileName: string; text: string; ok: boolean }[] }

const raceTitle = (r: CompetitionRace) => (r.heatWord ? `${r.label}, ${r.heatWord}` : r.label)

type Checked = { fileName: string; text: string; race: CompetitionRace | null; preview: LifPreview; results: ReturnType<typeof keepJudgments>['results']; wind: number | null }

/** The disqualifications and notes saved in these races. */
async function loadJudgments(supabase: Awaited<ReturnType<typeof loadCompetition>>['supabase'], races: CompetitionRace[]): Promise<SavedJudgment[]> {
  const rows = await allRows((from, to) =>
    supabase
      .from('current_results')
      .select('heat_id, entry_id, status, note')
      .in('event_round_id', [...new Set(races.map((r) => r.roundId))])
      .or('status.eq.dq,note.not.is.null')
      .order('heat_id')
      .order('entry_id')
      .range(from, to),
  )
  return rows.flatMap((r) => (r.heat_id && r.entry_id && r.status ? [{ heatId: r.heat_id, entryId: r.entry_id, status: r.status, note: r.note }] : []))
}

function check(files: { name: string; text: string }[], races: CompetitionRace[], judgments: SavedJudgment[]): Checked[] {
  const byKey = new Map(races.map((r) => [r.key, r]))
  return files.map(({ name, text }) => {
    const empty = { fileName: name, race: null, wind: null, rows: [], warnings: [], missing: [], canSave: false }
    const parsed = /\.txt$/i.test(name) ? parseArgusTxt(text, name) : parseLif(text)
    if (!parsed.ok) return { fileName: name, text, race: null, results: [], wind: null, preview: { ...empty, problems: [parsed.message] } }
    const f = parsed.file
    const race = byKey.get(raceKey(f.event, f.round, f.heat)) ?? null
    if (!race) {
      return {
        fileName: name,
        text,
        race: null,
        results: [],
        wind: null,
        preview: {
          ...empty,
          problems: [`Event ${f.event}, round ${f.round}, heat ${f.heat} is not a race of this competition. Were the start lists sent from EdgeTime?`],
        },
      }
    }
    const m = matchLif(f, race.startList, race.usesLanes)
    const { results, kept } = keepJudgments(race.heatId, m.results, judgments)
    const wind = race.windMeasured ? f.wind : null
    const show = (status: ResultStatus, mark: number | null) => (status === 'ok' && mark !== null ? formatMark(mark, 'time', { exact: true }) : STATUS_LABEL[status])
    const warnings = [...m.warnings]
    if (kept.length) warnings.push(`Stays disqualified (DQ), whatever the file says: ${kept.join('; ')}. To undo a DQ, change it on the Results page first.`)
    if (race.windMeasured && f.wind === null) warnings.push('No wind reading found in the file. The heat keeps its current wind; enter it on the Results page if needed.')
    if (wind !== null && race.currentWind !== null && wind !== race.currentWind) warnings.push(`This heat's wind is ${formatWind(race.currentWind)} now. Saving changes it to the file's ${formatWind(wind)}.`)
    return {
      fileName: name,
      text,
      race,
      results,
      wind,
      preview: {
        fileName: name,
        race: { title: raceTitle(race), official: race.official },
        wind: wind === null ? null : formatWind(wind),
        rows: results.map((r) => ({ name: r.name, result: show(r.status, r.mark) })),
        problems: m.problems,
        warnings,
        missing: m.missing,
        canSave: m.problems.length === 0 && results.length > 0,
      },
    }
  })
}

async function readUploads(form: FormData) {
  const uploads = form.getAll('files').filter((v): v is File => typeof v === 'object' && v !== null && 'text' in v && v.size > 0)
  if (uploads.length === 0) return { error: 'Choose one or more results files first (.lif or .txt).' }
  if (uploads.length > MAX_FILES) return { error: `Bring in at most ${MAX_FILES} files at a time.` }
  if (uploads.some((f) => f.size > MAX_BYTES)) return { error: 'One of the files is too large to be a timing results file.' }
  if (uploads.reduce((n, f) => n + f.size, 0) > MAX_TOTAL) return { error: 'These files are too large together. Bring them in a few at a time.' }
  return { files: await Promise.all(uploads.map(async (f) => ({ name: f.name.slice(0, 120), text: await f.text() }))) }
}

/** Step one: read the files and show what they contain, matched to the start lists. Nothing is saved. */
export async function checkLifFiles(_prev: TimingImportState, form: FormData): Promise<TimingImportState> {
  const competitionId = String(form.get('competition_id') ?? '')
  if (!UUID.test(competitionId)) return { step: 'idle', message: 'That competition was not found.' }
  const { supabase, canEnterResults } = await loadCompetition(competitionId, `/competitions/${competitionId}/timing`)
  if (!canEnterResults) return { step: 'idle', message: 'Only the meet’s managers, head officials and event officials can bring in results.' }

  const read = await readUploads(form)
  if ('error' in read) return { step: 'idle', message: read.error }
  const { races } = await loadTimingRaces(supabase, competitionId)
  const checked = check(read.files, races, await loadJudgments(supabase, races))
  return {
    step: 'preview',
    previews: checked.map((c) => c.preview),
    files: read.files,
    needsReason: checked.some((c) => c.preview.canSave && c.preview.race?.official),
  }
}

/** Step two: save every file that checked out. Official heats need a reason and go back to provisional. */
export async function saveLifFiles(prev: TimingImportState, form: FormData): Promise<TimingImportState> {
  const competitionId = String(form.get('competition_id') ?? '')
  if (!UUID.test(competitionId) || prev.step !== 'preview') return { step: 'idle', message: 'Check the files again before saving.' }
  const { supabase, canEnterResults } = await loadCompetition(competitionId, `/competitions/${competitionId}/timing`)
  if (!canEnterResults) return { step: 'idle', message: 'Only the meet’s managers, head officials and event officials can bring in results.' }

  const reason = String(form.get('reason') ?? '').trim().slice(0, 300)
  const { races } = await loadTimingRaces(supabase, competitionId)
  const checked = check(prev.files, races, await loadJudgments(supabase, races))
  if (checked.some((c) => c.preview.canSave && c.race?.official) && !reason) {
    return { ...prev, previews: checked.map((c) => c.preview), message: 'Some of these heats are already official. Say why their results change.' }
  }

  const lines: { fileName: string; text: string; ok: boolean }[] = []
  for (const c of checked) {
    if (!c.preview.canSave || !c.race) {
      lines.push({ fileName: c.fileName, text: 'Not saved: it has problems to fix first.', ok: false })
      continue
    }
    const results = {
      p_heat: c.race.heatId,
      p_results: c.results.map((r) => ({ entry: r.entryId, status: r.status, mark: r.mark, wind: null, note: r.note })),
      p_reason: c.race.official ? reason : null,
    }
    // Without a reading in the file, the heat's own wind is left alone.
    const { data: changed, error } = c.wind === null ? await supabase.rpc('save_heat_marks', results) : await supabase.rpc('save_heat_results', { ...results, p_wind: c.wind })
    const where = raceTitle(c.race)
    if (error) lines.push({ fileName: c.fileName, text: `${where}: not saved. You may not have permission, or the heat changed meanwhile.`, ok: false })
    else {
      const n = changed ?? 0
      lines.push({
        fileName: c.fileName,
        text: n === 0 ? `${where}: nothing had changed.` : `${where}: saved ${n} ${n === 1 ? 'change' : 'changes'}${c.race.official ? '; the approval was withdrawn' : ''}.`,
        ok: true,
      })
    }
  }
  revalidatePath(`/competitions/${competitionId}`, 'layout')
  return { step: 'saved', lines }
}
