'use client'

// Boxes that save themselves on leaving them, shared by the Results and Start lists tables. What is typed stays as a
// draft until it is saved, Enter goes to the same box of the next athlete, and rows hold still while someone types.
import { Check, CircleAlert, LoaderCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type FocusEvent, type KeyboardEvent } from 'react'
import type { Saved } from '@/app/(app)/competitions/result-actions'
import { cn } from '@/lib/utils'

export const CONTROL =
  'h-11 w-full min-w-0 rounded-md border border-input bg-line px-2 text-[16px] tabular-nums text-night @[44rem]:h-9 focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive disabled:border-transparent disabled:bg-transparent disabled:text-night disabled:opacity-100'
export const MENU_ITEM = 'flex min-h-11 cursor-default select-none items-center gap-3 rounded-sm px-3 text-[15px] text-night outline-none data-[highlighted]:bg-ice data-[disabled]:opacity-50'
export const MENU = 'z-40 min-w-60 rounded-md border border-border bg-line p-1 shadow-[0_18px_40px_-20px_rgba(12,30,48,.6)]'

/** Saves still on their way: they go one at a time, and the page refreshes once, after the last. */
let waiting = 0
async function save(work: () => Promise<Saved>): Promise<Saved & { last: boolean }> {
  waiting++
  const result = await work().catch(() => ({ message: 'Not saved. Check your connection, then try again.' }))
  return { ...result, last: --waiting === 0 }
}

type Note = { tone: 'saved' | 'error'; text: string } | null

export function useBoxes(locked: boolean) {
  // What is typed but not saved yet, by box; a box without a draft shows what is saved.
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [note, setNote] = useState<Note>(null)
  const [saving, startSaving] = useTransition()
  // While someone types, the rows hold still: a new place must not carry the row away.
  const [held, setHeld] = useState<string[] | null>(null)
  const router = useRouter()

  useEffect(() => {
    if (!saving) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving])

  const forget = (key: string) => setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== key)))
  const run = (work: () => Promise<Saved>, sent: Record<string, string> = {}, at?: string, after?: () => void) => {
    setNote(null)
    startSaving(async () => {
      const result = await save(work)
      startSaving(() => {
        if (result.last) router.refresh()
        setNote((n) => (result.message ? { tone: 'error', text: result.message } : n?.tone === 'error' ? n : { tone: 'saved', text: 'Saved' }))
        if (result.message) {
          if (at) setErrors((e) => ({ ...e, [at]: result.message! }))
          // A refused choice goes back to the saved one; a refused mark stays, to be corrected.
          if (at && (result.reset || /:(status|advance|heat)$/.test(at))) forget(at)
          return
        }
        // Only drafts that still say what was sent: someone may have typed on.
        setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => sent[k] !== v)))
        after?.()
      })
    })
  }
  const type = (key: string, value: string) => {
    setDrafts((d) => ({ ...d, [key]: value }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)))
    setNote((n) => (n?.tone === 'error' ? null : n))
  }
  const fail = (key: string, message: string) => {
    setErrors((e) => ({ ...e, [key]: message }))
    setNote({ tone: 'error', text: message })
  }

  // Enter goes to the same box of the next athlete, as in a spreadsheet.
  const down = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const column = [...(e.currentTarget.closest('ol')?.querySelectorAll<HTMLInputElement>(`input[data-col="${e.currentTarget.dataset.col}"]`) ?? [])].filter((x) => !x.disabled)
    const next = column[column.indexOf(e.currentTarget) + 1]
    if (next) next.focus()
    else e.currentTarget.blur()
  }
  const box = (key: string, saved: string, column: string, leave: (e: FocusEvent<HTMLInputElement>) => void) => ({
    value: drafts[key] ?? saved,
    onChange: (e: { target: { value: string } }) => type(key, e.target.value),
    onBlur: leave,
    onFocus: (e: { target: HTMLInputElement }) => e.target.select(),
    onKeyDown: down,
    'data-col': column,
    'aria-invalid': errors[key] ? true : undefined,
    disabled: locked,
    autoComplete: 'off',
  })

  /** The rows in the order they had when typing began, or as given. */
  const still = <T extends { entryId: string }>(rows: T[]): T[] => {
    if (!held) return rows
    const spot = new Map(held.map((id, i) => [id, i]))
    return [...rows].sort((a, b) => (spot.get(a.entryId) ?? 999) - (spot.get(b.entryId) ?? 999))
  }
  /** For the element around the rows. */
  const holding = (rows: { entryId: string }[]) => ({
    onFocus: () => held ?? setHeld(rows.map((r) => r.entryId)),
    onBlur: (e: FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setHeld(null)
    },
  })

  return { drafts, setDrafts, errors, setErrors, note, setNote, saving, run, type, forget, fail, box, still, holding, router }
}

export function SaveNote({ saving, note }: { saving: boolean; note: Note }) {
  return (
    <p role="status" className="min-w-20 max-w-[55%] text-[15px] font-medium">
      {saving ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
          Saving…
        </span>
      ) : note ? (
        <span className={cn('flex items-start gap-1.5', note.tone === 'error' ? 'text-destructive' : 'text-sprint-deep')}>
          {note.tone === 'error' ? <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> : <Check aria-hidden className="mt-0.5 size-4 shrink-0" />}
          {note.text}
        </span>
      ) : null}
    </p>
  )
}
