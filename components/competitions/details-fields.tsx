'use client'

import { Check, CircleAlert, Copy, LoaderCircle, PencilLine } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { createContext, startTransition, use, useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentProps, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { Saved } from '@/app/(app)/competitions/result-actions'
import { type DetailName, saveDetails } from '@/app/(app)/competitions/details-actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type Values = Partial<Record<DetailName, string>>
type Errors = Values
/**
 * "Take requests" and the events' boxes move each other in the database; this shows it while the save is on its way.
 * `events`: what the switch just did to every event, or null.
 */
type Requests = { on: boolean; events: boolean | null }
type Shared = { save: (patch: Values) => ReturnType<typeof saveDetails>; saved: (name: DetailName) => string; requests: Requests; limitBy: string; openOne: (work: () => Promise<Saved>) => Promise<Saved>; markUnsaved: (row: string, unsaved: boolean) => void; canEdit: boolean }

const DetailsContext = createContext<Shared | null>(null)
const RowContext = createContext<{ errors: Errors; hintId?: string }>({ errors: {} })
export const useDetails = () => {
  const shared = use(DetailsContext)
  if (!shared) throw new Error('Details fields need a DetailsProvider')
  return shared
}

/** Holds what is saved, so each row knows whether it has something new, and warns before leaving with unsaved typing. */
export function DetailsProvider({ id, initial, canEdit, children }: { id: string; initial: Values; canEdit: boolean; children: ReactNode }) {
  const saved = useRef(initial)
  const unsaved = useRef(new Set<string>())
  const router = useRouter()
  // The rest of the page (the Empty marks, the sponsor's name) catches up once the person pauses, so it never holds up the next save.
  const refresh = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(refresh.current), [])
  const [moved, setMoved] = useState<Requests | null>(null)
  const moving = useRef(0)
  const on = moved?.on ?? initial.registrationOpen === 'on'
  const events = moved?.events ?? null
  const [limitBy, setLimitBy] = useState(initial.limitBy ?? 'both')
  const was = useRef(on)
  useEffect(() => {
    // Switching requests on switches accepting by itself on, in the database.
    saved.current = { ...saved.current, registrationOpen: on ? 'on' : '', ...(on && !was.current && { autoAccept: 'on' }) }
    was.current = on
  }, [on])
  const shared = useMemo<Shared>(() => {
    // Let go in the same transition as the refresh, so nothing old shows in between.
    const move = async <T,>(next: (now: Requests | null) => Requests, work: () => Promise<T>) => {
      moving.current++
      setMoved(next)
      try {
        return await work()
      } finally {
        if (--moving.current === 0)
          startTransition(() => {
            router.refresh()
            setMoved(null)
          })
      }
    }
    return {
      canEdit,
      saved: (name) => saved.current[name] ?? '',
      save: async (patch) => {
        clearTimeout(refresh.current)
        const all = patch.registrationOpen
        const result = await (all === undefined ? saveDetails(id, patch) : move(() => ({ on: all === 'on', events: all === 'on' }), () => saveDetails(id, patch)))
        if (result.ok) {
          // The switch keeps itself up to date above: an event may have moved it again since this was sent.
          if (all === undefined) saved.current = { ...saved.current, ...patch }
          if (patch.limitBy) setLimitBy(patch.limitBy)
          clearTimeout(refresh.current)
          if (all === undefined) refresh.current = setTimeout(() => router.refresh(), 2000)
        }
        return result
      },
      requests: { on, events },
      limitBy,
      openOne: (work) => move((now) => ({ on: true, events: now?.events ?? null }), work),
      markUnsaved: (row, yes) => void (yes ? unsaved.current.add(row) : unsaved.current.delete(row)),
    }
  }, [id, canEdit, router, on, events, limitBy])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (unsaved.current.size > 0) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  return <DetailsContext value={shared}>{children}</DetailsContext>
}

/** One card of settings with its title; the list beside the page jumps to it by `id`. */
export function DetailsSection({ id, title, description, aside, children }: { id: string; title: string; description?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-36 lg:scroll-mt-20 xl:scroll-mt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h3 id={`${id}-title`} className="text-[22px] font-bold italic leading-tight text-night">
          {title}
        </h3>
        {aside}
      </div>
      {description && <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">{description}</p>}
      <div className="mt-3 divide-y divide-border rounded-lg border border-border border-t-[3px] border-t-sprint bg-line px-4 sm:px-6">{children}</div>
    </section>
  )
}

/** A label on the left and its content on the right; stacked on phones. */
export function PlainRow({ label, id, children }: { label: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="grid scroll-mt-36 gap-x-8 gap-y-2 py-4 md:grid-cols-[11rem_minmax(0,1fr)] lg:scroll-mt-20 xl:scroll-mt-8">
      <p className="text-[15px] font-semibold text-night md:pt-2.5">{label}</p>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </div>
  )
}

type State = { phase: 'idle' | 'typing' | 'saving' | 'saved' } | { phase: 'error'; message?: string; errors: Errors }

/**
 * A setting, or a few that belong together (the days and times), that saves itself: lists, switches and choices at
 * once, typed answers when the person leaves the row or presses Enter. `waitFor` holds a save back until that box
 * has an answer.
 */
export function SettingRow({ label, htmlFor, hint, waitFor, children }: { label: string; htmlFor?: string; hint?: ReactNode; waitFor?: { name: DetailName; value: string; needs: DetailName }; children: ReactNode }) {
  const { save, saved, markUnsaved, canEdit } = useDetails()
  const box = useRef<HTMLDivElement>(null)
  const sending = useRef<string>(undefined)
  const [state, setState] = useState<State>({ phase: 'idle' })
  const hintId = hint ? `${htmlFor ?? label.toLowerCase().replace(/\W+/g, '-')}-hint` : undefined
  const errors = state.phase === 'error' ? state.errors : {}

  function read(): Values {
    const values: Values = {}
    for (const el of box.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[name]') ?? []) {
      const name = el.name as DetailName
      if (el instanceof HTMLInputElement && el.type === 'radio') {
        if (el.checked) values[name] = el.value
      } else if (el instanceof HTMLInputElement && el.type === 'checkbox') values[name] = el.checked ? 'on' : ''
      else values[name] = el.value.trim()
    }
    return values
  }
  const isNew = (values: Values) => Object.entries(values).some(([name, value]) => value !== saved(name as DetailName))

  async function commit() {
    const values = read()
    const key = JSON.stringify(values)
    if (key === sending.current) return
    if (!isNew(values)) {
      // Typed back to what is already saved: nothing to send, and an old error no longer applies.
      markUnsaved(label, false)
      setState((s) => (s.phase === 'typing' || s.phase === 'error' ? { phase: 'idle' } : s))
      return
    }
    sending.current = key
    markUnsaved(label, true)
    setState({ phase: 'saving' })
    const result = await save(values).catch(() => ({ ok: false as const, message: 'Not saved. Check your internet, then try again.', fieldErrors: undefined }))
    // Something newer was sent from this row meanwhile: its answer is the one to show.
    if (sending.current !== key) return
    sending.current = undefined
    if (result.ok) {
      const typedMore = isNew(read())
      markUnsaved(label, typedMore)
      setState({ phase: typedMore ? 'typing' : 'saved' })
      return
    }
    const all = result.fieldErrors ?? {}
    const here = Object.fromEntries(Object.entries(all).filter(([name]) => name in values))
    const elsewhere = Object.entries(all).find(([name]) => !(name in values))?.[1]
    setState({ phase: 'error', errors: here, message: result.message ?? (elsewhere && `Not saved. Another setting on this page needs fixing first: ${elsewhere}`) })
  }

  function onChange(e: ChangeEvent<HTMLDivElement>) {
    const el = e.target as unknown as HTMLInputElement
    const values = read()
    const waiting = waitFor && values[waitFor.name] === waitFor.value && !values[waitFor.needs]
    if (!waiting && (el.tagName === 'SELECT' || el.type === 'radio' || el.type === 'checkbox')) void commit()
    else {
      markUnsaved(label, isNew(values))
      setState((s) => (s.phase === 'error' ? s : { phase: 'typing' }))
    }
  }
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) void commit()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing) void commit()
  }

  return (
    <div className="grid gap-x-8 gap-y-2 py-4 md:grid-cols-[11rem_minmax(0,1fr)]">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-[15px] font-semibold text-night md:pt-2.5">
          {label}
        </label>
      ) : (
        <p id={`${label.toLowerCase().replace(/\W+/g, '-')}-label`} className="text-[15px] font-semibold text-night md:pt-2.5">
          {label}
        </p>
      )}
      <div
        ref={box}
        onChange={canEdit ? onChange : undefined}
        onBlur={canEdit ? onBlur : undefined}
        onKeyDown={canEdit ? onKeyDown : undefined}
        role={htmlFor ? undefined : 'group'}
        aria-labelledby={htmlFor ? undefined : `${label.toLowerCase().replace(/\W+/g, '-')}-label`}
        className="min-w-0 max-w-2xl"
      >
        <RowContext value={{ errors, hintId }}>{children}</RowContext>
        {hint && (
          <p id={hintId} className="mt-1.5 text-sm text-muted-foreground">
            {hint}
          </p>
        )}
        <div role="status" className="text-sm font-medium">
          {state.phase === 'typing' && (
            <Note icon={<PencilLine />} className="text-muted-foreground">
              Saves when you leave this box
            </Note>
          )}
          {state.phase === 'saving' && (
            <Note icon={<LoaderCircle className="motion-safe:animate-spin" />} className="text-muted-foreground">
              Saving…
            </Note>
          )}
          {state.phase === 'saved' && (
            <Note icon={<Check strokeWidth={3} />} className="text-sprint-deep">
              Saved
            </Note>
          )}
          {state.phase === 'error' && (
            <div className="flex flex-wrap items-center gap-x-3">
              <Note icon={<CircleAlert />} className="text-destructive">
                {state.message ?? 'Not saved yet. Fix the marked box.'}
              </Note>
              {state.message && (
                <Button type="button" size="sm" variant="outline" className="mt-1.5" onClick={() => void commit()}>
                  Try again
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Note({ icon, className, children }: { icon: ReactNode; className: string; children: ReactNode }) {
  return (
    <p className={cn('mt-1.5 flex items-center gap-1.5 [&_svg]:size-4 [&_svg]:shrink-0', className)}>
      <span aria-hidden="true">{icon}</span>
      {children}
    </p>
  )
}

/** What every control shares: its saved value, whether it can be changed, and its error for screen readers. */
function useControl(name: DetailName) {
  const { canEdit, saved } = useDetails()
  const { errors, hintId } = use(RowContext)
  const error = errors[name]
  const [initial] = useState(() => saved(name))
  return {
    error,
    props: {
      id: name,
      name,
      defaultValue: initial,
      disabled: !canEdit,
      'aria-invalid': error ? (true as const) : undefined,
      'aria-describedby': [hintId, error && `${name}-error`].filter(Boolean).join(' ') || undefined,
    },
  }
}

function ErrorText({ name, error }: { name: string; error?: string }) {
  return error ? (
    <p id={`${name}-error`} className="mt-1.5 text-sm font-medium text-destructive">
      {error}
    </p>
  ) : null
}

export function TextSetting({ name, ...input }: { name: DetailName } & Omit<ComponentProps<typeof Input>, 'name' | 'id' | 'defaultValue'>) {
  const { props, error } = useControl(name)
  return (
    <>
      <Input {...input} {...props} />
      <ErrorText name={name} error={error} />
    </>
  )
}

export function LongTextSetting({ name, maxLength, rows = 5 }: { name: DetailName; maxLength: number; rows?: number }) {
  const { props, error } = useControl(name)
  return (
    <>
      <textarea
        {...props}
        rows={rows}
        maxLength={maxLength}
        className="block w-full rounded-md border border-input bg-line px-3 py-2.5 text-[16px] leading-relaxed text-night transition-colors focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive"
      />
      <ErrorText name={name} error={error} />
    </>
  )
}

export function SelectSetting({ name, options }: { name: DetailName; options: { value: string; label: string }[] }) {
  const { props, error } = useControl(name)
  return (
    <>
      <Select {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
      <ErrorText name={name} error={error} />
    </>
  )
}

/** A day and a time side by side, under their own small label. */
export function DateTimeSetting({ label, dateName, timeName, hint }: { label: string; dateName: DetailName; timeName: DetailName; hint?: string }) {
  const date = useControl(dateName)
  const time = useControl(timeName)
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm font-medium text-muted-foreground">{label}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
        <Input type="date" aria-label={`${label}: day`} {...date.props} className="min-w-0" />
        <Input type="time" aria-label={`${label}: time`} {...time.props} className="min-w-0 tabular-nums" />
      </div>
      {hint && <p className="mt-1.5 text-sm text-muted-foreground">{hint}</p>}
      <ErrorText name={dateName} error={date.error ?? time.error} />
    </div>
  )
}

/** On or off, said in words beside the switch. */
export function SwitchSetting({ name, on, off }: { name: DetailName; on: string; off: string }) {
  const { props } = useControl(name)
  const { defaultValue, ...rest } = props
  const [checked, setChecked] = useState(defaultValue === 'on')
  // Opening an event moves "Take requests" too, and that one switches "Accept requests" on.
  const { requests } = useDetails()
  const [seen, setSeen] = useState(requests.on)
  if (requests.on !== seen) {
    setSeen(requests.on)
    if (name === 'registrationOpen' || (name === 'autoAccept' && requests.on)) setChecked(requests.on)
  }
  return (
    <label className={cn('flex min-h-11 items-center gap-3', rest.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
      <input {...rest} type="checkbox" role="switch" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring motion-reduce:transition-none',
          checked ? 'bg-sprint-deep' : 'bg-[#8496a7]',
        )}
      >
        <span className={cn('absolute left-1 top-1 size-5 rounded-full bg-white transition-transform motion-reduce:transition-none', checked && 'translate-x-5')} />
      </span>
      <span className="text-[16px] text-night">{checked ? on : off}</span>
    </label>
  )
}

export function ChoiceSetting({ name, options, onPick }: { name: DetailName; options: readonly { value: string; label: string; hint: string }[]; onPick?: (value: string) => void }) {
  const { props, error } = useControl(name)
  return (
    <>
      <div className="grid gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer items-start gap-3 rounded-md border border-border py-3 pl-4 pr-3 transition-colors hover:bg-ice/60 has-[:checked]:border-sprint-deep has-[:checked]:bg-ice has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              defaultChecked={props.defaultValue === o.value}
              disabled={props.disabled}
              onChange={() => onPick?.(o.value)}
              className="mt-1 size-5 shrink-0 accent-sprint-deep"
            />
            <span className="grid gap-0.5">
              <span className="text-[15px] font-semibold text-night">{o.label}</span>
              <span className="text-sm text-muted-foreground">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <ErrorText name={name} error={error} />
    </>
  )
}

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Clipboard blocked: the address is on screen to select.
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <a href={url} target="_blank" rel="noopener" className="min-w-0 break-all py-2 text-[16px] font-medium text-sprint-deep underline-offset-4 hover:underline">
        {url}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
      </Button>
    </div>
  )
}

/** Picking a file uploads it straight away, like every other setting on the page. */
export function FileSetting({ id, name, competitionId, upload, remove, has, what, hint, pdf = false, children }: { id: string; name: string; competitionId: string; upload: (form: FormData) => Promise<void>; remove: (form: FormData) => Promise<void>; has: boolean; what: string; hint: string; /** A PDF of at most 5 MB instead of an image of at most 2. */ pdf?: boolean; children: ReactNode }) {
  const { canEdit } = useDetails()
  const maxMb = pdf ? 5 : 2
  const [tooBig, setTooBig] = useState(false)
  const [sending, setSending] = useState(false)
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const over = file.size > maxMb * 1024 * 1024
    setTooBig(over)
    if (over) {
      e.target.value = ''
      return
    }
    setSending(true)
    e.target.form?.requestSubmit()
  }
  return (
    <div>
      {children}
      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <form
            action={async (form) => {
              try {
                await upload(form)
              } finally {
                setSending(false)
              }
            }}
          >
            <input type="hidden" name="competition_id" value={competitionId} />
            <input id={id} name={name} type="file" accept={pdf ? 'application/pdf,.pdf' : 'image/jpeg,image/png,image/webp'} onChange={pick} disabled={sending} aria-describedby={`${id}-hint`} className="peer sr-only" />
            <label
              htmlFor={id}
              className="inline-flex h-11 cursor-pointer items-center rounded-md border border-input px-4 text-[15px] font-medium text-night transition-colors hover:bg-ice hover:text-sprint-deep peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring peer-disabled:pointer-events-none peer-disabled:opacity-60"
            >
              {sending ? 'Uploading…' : `${has ? 'Change' : 'Add'} ${what}`}
            </label>
          </form>
          {has && (
            <form action={remove}>
              <input type="hidden" name="competition_id" value={competitionId} />
              <Button type="submit" variant="ghost" className="px-4 text-[15px] text-muted-foreground">
                Remove
              </Button>
            </form>
          )}
        </div>
      )}
      {canEdit && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {tooBig && (
        <p role="alert" className="mt-1.5 text-sm font-medium text-destructive">
          That {pdf ? 'PDF' : 'image'} is over {maxMb} MB. Choose a smaller one.
        </p>
      )}
    </div>
  )
}
