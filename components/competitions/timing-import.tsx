'use client'

import { useActionState, useState } from 'react'
import { checkLifFiles, saveLifFiles, type LifPreview, type TimingImportState } from '@/app/(app)/competitions/timing-actions'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { cn } from '@/lib/utils'

/** Timing results in two steps: check the .lif (FinishLynx) or .txt (Argus) files against the start lists, then save what checked out. */
export function TimingImport({ competitionId }: { competitionId: string }) {
  const [round, setRound] = useState(0)
  return <ImportSteps key={round} competitionId={competitionId} onReset={() => setRound((n) => n + 1)} />
}

function ImportSteps({ competitionId, onReset }: { competitionId: string; onReset: () => void }) {
  const [checked, check, checking] = useActionState<TimingImportState, FormData>(checkLifFiles, { step: 'idle' })
  const [saved, save, saving] = useActionState<TimingImportState, FormData>(
    (_prev, form) => saveLifFiles(checked, form),
    { step: 'idle' },
  )

  if (saved.step === 'saved') {
    return (
      <div className="grid gap-5">
        <ul className="grid gap-2">
          {saved.lines.map((l) => (
            <li key={l.fileName} className="flex gap-3 text-[15px]">
              <span aria-hidden="true" className={cn('mt-[7px] size-2 shrink-0 rounded-full', l.ok ? 'bg-sprint-deep' : 'bg-destructive')} />
              <span>
                <span className="font-semibold">{l.fileName}</span>: {l.text}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">Results saved from files are provisional until they are approved on the Results page.</p>
        <Button type="button" variant="outline" onClick={onReset} className="justify-self-start">
          Bring in more files
        </Button>
      </div>
    )
  }

  if (checked.step === 'preview') {
    const ready = checked.previews.filter((p) => p.canSave)
    const message = saved.step === 'idle' ? saved.message : saved.step === 'preview' ? saved.message : undefined
    return (
      <form action={save} className="grid gap-6">
        <input type="hidden" name="competition_id" value={competitionId} />
        <div className="grid gap-4">
          {checked.previews.map((p) => (
            <PreviewCard key={p.fileName} preview={p} />
          ))}
        </div>
        {message && <FormMessage tone="error">{message}</FormMessage>}
        {checked.needsReason && (
          <div className="max-w-xl">
            <Field
              name="reason"
              label="Reason for the correction"
              hint="Some of these heats are official. Saving withdraws their approval until someone approves again."
              maxLength={300}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button type="submit" disabled={saving || ready.length === 0}>
            {saving ? 'Saving…' : ready.length === checked.previews.length ? 'Save these results' : `Save the ${ready.length} that checked out`}
          </Button>
          <Button type="button" variant="outline" onClick={onReset} disabled={saving}>
            Choose other files
          </Button>
          {ready.length < checked.previews.length && (
            <p className="text-sm text-muted-foreground">Files with problems are left out. Fix them in the timing system and bring them in again.</p>
          )}
        </div>
      </form>
    )
  }

  return (
    <form action={check} className="grid gap-4">
      <input type="hidden" name="competition_id" value={competitionId} />
      {'message' in checked && checked.message && <FormMessage tone="error">{checked.message}</FormMessage>}
      <label className="grid max-w-xl gap-2">
        <span className="text-[15px] font-semibold">Results files</span>
        <input
          type="file"
          name="files"
          accept=".lif,.LIF,.txt,.TXT,text/plain"
          multiple
          required
          className="block w-full rounded-md border border-input bg-background text-[15px] file:mr-4 file:border-0 file:border-r file:border-input file:bg-muted file:px-4 file:py-2.5 file:font-semibold file:text-night"
        />
        <span className="text-sm text-muted-foreground">One file per race: .lif from FinishLynx or .txt from Argus. Several at once is fine.</span>
      </label>
      <Button type="submit" disabled={checking} className="justify-self-start">
        {checking ? 'Checking…' : 'Check the files'}
      </Button>
    </form>
  )
}

function PreviewCard({ preview: p }: { preview: LifPreview }) {
  return (
    <section className={cn('rounded-lg border bg-card', p.canSave ? 'border-border' : 'border-destructive/50')}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3">
        <h3 className="text-[16px] font-semibold text-night">
          {p.race ? p.race.title : 'Race not found'}
          {p.race?.official && <span className="ml-2 text-sm font-medium text-amber-700">Official</span>}
        </h3>
        <p className="text-sm text-muted-foreground">
          {p.fileName}
          {p.wind && <> · wind {p.wind}</>}
        </p>
      </header>
      <div className="grid gap-3 px-4 py-3">
        {p.problems.length > 0 && (
          <ul className="grid gap-1 text-[15px] text-destructive">
            {p.problems.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {p.warnings.length > 0 && (
          <ul className="grid gap-1 text-[15px] text-amber-800">
            {p.warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {p.rows.length > 0 && (
          <ol className="grid gap-x-6 sm:grid-cols-2">
            {p.rows.map((r) => (
              <li key={r.name} className="flex justify-between gap-4 py-1.5 text-[15px]">
                <span>{r.name}</span>
                <span className="font-semibold tabular-nums text-night">{r.result}</span>
              </li>
            ))}
          </ol>
        )}
        {p.missing.length > 0 && p.race && (
          <p className="text-sm text-muted-foreground">Not in the file, so left as they are: {p.missing.join('; ')}.</p>
        )}
      </div>
    </section>
  )
}
