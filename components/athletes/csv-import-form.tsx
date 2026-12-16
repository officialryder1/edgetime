'use client'

import { Download } from 'lucide-react'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import type { ImportState } from '@/lib/athlete-import'

/**
 * Upload a spreadsheet saved as CSV. Shared by the organizer registry and coaches' My athletes; the action decides
 * where the athletes go. Every problem row is listed with its spreadsheet line so it can be fixed and re-uploaded.
 */
export function CsvImportForm({
  action,
  hidden,
  dateOfBirthNeeded,
}: {
  action: (prev: ImportState, form: FormData) => Promise<ImportState>
  hidden?: Record<string, string>
  dateOfBirthNeeded: boolean
}) {
  const [state, run, pending] = useActionState(action, { status: 'idle' } as ImportState)
  return (
    <form action={run} className="grid max-w-2xl gap-4">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <ol className="grid list-decimal gap-1 pl-5 text-[15px] text-muted-foreground marker:font-semibold marker:text-night">
        <li>
          <a href="/templates/athletes.csv" download className="inline-flex items-center gap-1.5 font-semibold text-sprint-deep underline-offset-4 hover:underline">
            <Download aria-hidden="true" className="size-4" />
            Download the template
          </a>{' '}
          and open it in Excel or Google Sheets.
        </li>
        <li>
          One athlete per row: first and last name, sex (F or M), date of birth as day/month/year
          {dateOfBirthNeeded ? '' : ' (optional)'}, country (NG, or a name like Ghana; empty means none) and club or school.
        </li>
        <li>Save as CSV (Excel: File, Save as, CSV. Google Sheets: File, Download, CSV) and choose that file below.</li>
      </ol>

      {state.status === 'success' && state.message && <FormMessage tone="success">{state.message}</FormMessage>}
      {state.status === 'error' && state.message && (
        <FormMessage tone="error">
          {state.message}
          {state.problems && (
            <ul className="mt-2 grid gap-1">
              {state.problems.slice(0, 20).map((p) => (
                <li key={`${p.line}-${p.message}`}>
                  <span className="font-semibold tabular-nums">Row {p.line}:</span> {p.message}
                </li>
              ))}
              {state.problems.length > 20 && <li>and {state.problems.length - 20} more rows.</li>}
            </ul>
          )}
        </FormMessage>
      )}

      <label className="grid gap-2">
        <span className="text-[15px] font-semibold">Spreadsheet (CSV)</span>
        <input
          type="file"
          name="file"
          accept=".csv,text/csv,.txt"
          required
          className="block w-full rounded-md border border-input bg-background text-[15px] file:mr-4 file:border-0 file:border-r file:border-input file:bg-muted file:px-4 file:py-2.5 file:font-semibold file:text-night"
        />
        <span className="text-sm text-muted-foreground">
          Nothing is added until every row is right. Athletes already on the list are skipped, so uploading twice is safe.
        </span>
      </label>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? 'Adding…' : 'Add athletes from the file'}
      </Button>
    </form>
  )
}
