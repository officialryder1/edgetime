'use client'

import { CheckCircle2, Download, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react'
import { useActionState, useEffect, useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Avatar } from '@/components/ui/avatar'
import { IMPORT_MAX_BYTES, parseCsv, readAthletes, type ImportedAthlete, type ImportProblem, type ImportState } from '@/lib/athlete-import'
import { cn } from '@/lib/utils'
import { nameColor } from '@/lib/athletes'

type Checked = { name: string; athletes: ImportedAthlete[]; problems: ImportProblem[] }
const PREVIEW = 5

/**
 * Add a whole squad from a spreadsheet saved as CSV. Sits at the top of the page so nobody has to scroll past the
 * one-athlete form to find it. The file is checked in the browser as soon as it is chosen or dropped, so problems show
 * before anything is sent; the server checks it again and saves all rows or none.
 */
export function CsvImportForm({
  action,
  hidden,
  dateOfBirthNeeded,
  title,
}: {
  action: (prev: ImportState, form: FormData) => Promise<ImportState>
  hidden?: Record<string, string>
  dateOfBirthNeeded: boolean
  title: string
}) {
  const [state, run, pending] = useActionState(action, { status: 'idle' } as ImportState)
  const [checked, setChecked] = useState<Checked | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const problemsBox = useRef<HTMLDivElement>(null)

  const problems = checked ? checked.problems : []
  const done = state.status === 'success' && !checked

  // After a save the preview closes and the success message shows in its place.
  useEffect(() => {
    if (state.status === 'success') reset()
  }, [state])

  // Move focus to the list of problems so keyboard and screen reader users land on what to fix.
  useEffect(() => {
    if (problems.length) problemsBox.current?.focus()
  }, [problems.length])

  async function check(file: File | undefined) {
    if (!file) return setChecked(null)
    const tooBig = file.size > IMPORT_MAX_BYTES
    const text = tooBig ? '' : await file.text()
    const read = tooBig
      ? { athletes: [], problems: [{ line: 1, message: 'The file is too big. Import at most 500 athletes at a time.' }] }
      : readAthletes(parseCsv(text), { today: new Date().toISOString().slice(0, 10), requireDateOfBirth: dateOfBirthNeeded })
    setChecked({ name: file.name, ...read })
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    const files = e.dataTransfer.files
    if (!files.length || !input.current) return
    input.current.files = files
    void check(files[0])
  }

  function reset() {
    if (input.current) input.current.value = ''
    setChecked(null)
  }

  return (
    <form action={run} className="rounded-lg border border-border bg-card">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}

      <label
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col gap-4 rounded-lg border-2 border-dashed p-4 transition-colors sm:flex-row sm:items-center sm:p-5',
          'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sprint-deep',
          dragging ? 'border-sprint bg-ice' : 'border-sprint-deep/30 bg-ice/40 hover:border-sprint-deep/60',
          checked && 'hidden',
        )}
      >
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-md bg-sprint-deep text-white">
          <FileSpreadsheet className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold text-night">{title}</span>
          <span className="mt-0.5 block text-[15px] text-muted-foreground">
            Drop a CSV file here, or choose one. Excel and Google Sheets both save CSV.
          </span>
        </span>
        <span className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-md bg-sprint-deep px-4 text-[15px] font-semibold text-white sm:self-center">
          <Upload aria-hidden="true" className="size-4" />
          Choose file
        </span>
        <input
          ref={input}
          type="file"
          name="file"
          accept=".csv,text/csv,.txt"
          required
          onChange={(e) => void check(e.target.files?.[0])}
          className="sr-only"
        />
      </label>

      {!checked && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-4 pt-3 text-[15px] sm:px-5">
          <a href="/templates/athletes.csv" download className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-sprint-deep underline-offset-4 hover:underline">
            <Download aria-hidden="true" className="size-4" />
            Download the template
          </a>
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-sprint-deep">What goes in each column?</summary>
            <dl className="mt-2 grid max-w-xl grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground">
              <dt className="font-semibold text-night">Names</dt>
              <dd>First name and last name, in two columns.</dd>
              <dt className="font-semibold text-night">Sex</dt>
              <dd>F or M.</dd>
              <dt className="font-semibold text-night">Date of birth</dt>
              <dd>Day/month/year, like 25/03/2010{dateOfBirthNeeded ? '.' : '. Optional.'}</dd>
              <dt className="font-semibold text-night">Country</dt>
              <dd>NG, or a name like Ghana. Empty means {dateOfBirthNeeded ? 'Nigeria' : 'none'}.</dd>
              <dt className="font-semibold text-night">Club</dt>
              <dd>Club or school. Optional.</dd>
            </dl>
          </details>
        </div>
      )}

      {state.status === 'error' && state.message && (
        <div className="px-4 pb-4 sm:px-5">
          <FormMessage tone="error">
            {state.message}
            {state.problems?.slice(0, 12).map((p) => (
              <span key={`${p.line}-${p.message}`} className="mt-1 block">
                Row {p.line}: {p.message}
              </span>
            ))}
          </FormMessage>
        </div>
      )}

      {done && (
        <div className="px-4 pb-4 sm:px-5">
          <FormMessage tone="success">
            <span className="flex items-start gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sprint-deep" />
              {state.message}
            </span>
          </FormMessage>
        </div>
      )}

      {checked && (
        <div className="grid gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-[15px]">
              <FileSpreadsheet aria-hidden="true" className="size-5 shrink-0 text-sprint-deep" />
              <span className="truncate font-semibold text-night">{checked.name}</span>
            </p>
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Choose another file
            </Button>
          </div>

          {problems.length > 0 ? (
            <div ref={problemsBox} tabIndex={-1} role="alert" aria-labelledby="import-problems" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 outline-none">
              <p id="import-problems" className="font-semibold text-destructive">
                {problems.length === 1 ? '1 row needs fixing' : `${problems.length} rows need fixing`}
              </p>
              <ul className="mt-2 grid gap-1 text-[15px] text-night">
                {problems.slice(0, 12).map((p) => (
                  <li key={`${p.line}-${p.message}`}>
                    <span className="font-display font-semibold tabular-nums">Row {p.line}</span>
                    <span className="text-muted-foreground"> · </span>
                    {p.message}
                  </li>
                ))}
                {problems.length > 12 && <li className="text-muted-foreground">and {problems.length - 12} more.</li>}
              </ul>
              <p className="mt-2 text-sm text-muted-foreground">Nothing has been added. Fix these rows in the spreadsheet, save it again and choose it here.</p>
            </div>
          ) : (
            <div>
              <p className="flex items-baseline gap-2">
                <span className="font-display text-[28px] font-bold leading-none tabular-nums text-night">{checked.athletes.length}</span>
                <span className="font-semibold text-night">{checked.athletes.length === 1 ? 'athlete' : 'athletes'} ready to add</span>
              </p>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {checked.athletes.slice(0, PREVIEW).map((a) => (
                  <li key={`${a.first_name}|${a.last_name}|${a.date_of_birth}`} className="flex items-center gap-2 py-2 text-[15px]">
                    <Avatar name={`${a.first_name} ${a.last_name}`} className="size-8 text-[13px]" />
                    <Flag code={a.country_code ?? (dateOfBirthNeeded ? 'NG' : null)} />
                    <span className={cn('min-w-0 flex-1 truncate font-semibold', nameColor(a.sex))}>
                      {a.last_name.toLocaleUpperCase('en')}, {a.first_name}
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      <span className={nameColor(a.sex)}>{a.sex === 'female' ? 'F' : 'M'}</span>
                      {a.date_of_birth && ` · ${a.date_of_birth.slice(0, 4)}`}
                    </span>
                  </li>
                ))}
              </ul>
              {checked.athletes.length > PREVIEW && (
                <p className="mt-2 text-sm text-muted-foreground">and {checked.athletes.length - PREVIEW} more.</p>
              )}
              <p className="mt-3 text-sm text-muted-foreground">Anyone already on the list is skipped, so adding the same file twice is safe.</p>
            </div>
          )}

          {problems.length === 0 && (
            <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
              {pending ? 'Adding…' : `Add ${checked.athletes.length} ${checked.athletes.length === 1 ? 'athlete' : 'athletes'}`}
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
