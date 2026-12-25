'use client'

// Each event's registration settings in one table: taking requests or not, places, entry standard. Boxes save on leaving.
import { saveEventRegistration } from '@/app/(app)/competitions/registration-actions'
import { CONTROL, SaveNote, useBoxes } from '@/components/competitions/use-boxes'
import { GenderText } from '@/components/ui/gender-text'
import { SEXES, type EventSex } from '@/lib/events'
import { MARK_EXAMPLE, type ResultKind } from '@/lib/results'
import { cn } from '@/lib/utils'

export type RegistrationRow = {
  id: string
  name: string
  sex: EventSex
  age: string | null
  hidden: boolean
  kind: ResultKind
  relay: boolean
  entered: number
  waiting: number
  open: boolean
  max: string
  standard: string
}

const COLUMNS = '@[44rem]:grid-cols-[minmax(0,1fr)_9rem_8rem_10rem]'

export function RegistrationBoard({ rows }: { rows: RegistrationRow[] }) {
  const { drafts, errors, note, saving, run, type, forget, box } = useBoxes(false)

  const leave = (row: RegistrationRow, field: 'max' | 'standard') => {
    const key = `${row.id}:${field}`
    const typed = drafts[key]?.trim()
    if (typed === undefined) return
    if (typed === row[field]) return forget(key)
    run(() => saveEventRegistration(row.id, field === 'max' ? { max: typed } : { standard: typed }), { [key]: drafts[key]! }, key)
  }

  return (
    <div className="@container">
      <div className="flex min-h-7 justify-end">
        <SaveNote saving={saving} note={note} />
      </div>
      {SEXES.map(({ value, label }) => {
        const list = rows.filter((r) => r.sex === value)
        if (list.length === 0) return null
        return (
          <section key={value} aria-label={`${label}’s events`} className="mb-8">
            <div className={cn('grid items-end gap-x-4 border-b-2 border-sprint pb-2', COLUMNS)}>
              <h4 className="text-[20px] font-bold italic">
                <GenderText>{label}</GenderText>
              </h4>
              {['Requests', 'Places', 'Entry standard'].map((h) => (
                <span key={h} aria-hidden className="hidden text-[14px] font-semibold text-night/75 @[44rem]:block">
                  {h}
                </span>
              ))}
            </div>
            <ol className="divide-y divide-border border-b border-border">
              {list.map((r) => {
                const what = `${r.name}, ${label}${r.age ? ` ${r.age}` : ''}`
                const open = drafts[`${r.id}:open`] ? drafts[`${r.id}:open`] === 'on' : r.open
                const full = r.max !== '' && r.entered >= Number(r.max)
                const problem = errors[`${r.id}:open`] ?? errors[`${r.id}:max`] ?? errors[`${r.id}:standard`]
                return (
                  <li key={r.id} aria-label={what} className={cn('grid grid-cols-2 items-center gap-x-4 gap-y-3 py-3 @[44rem]:py-2', COLUMNS)}>
                    <div className="col-span-full min-w-0 @[44rem]:col-span-1">
                      <p className="font-semibold text-night">
                        {r.name}
                        {r.age && <span className="font-normal text-muted-foreground">, {r.age}</span>}
                      </p>
                      <p className="text-[14px] text-muted-foreground">
                        {r.max ? `${r.entered} of ${r.max} places taken` : `${r.entered} entered`}
                        {r.waiting > 0 && `, ${r.waiting} waiting`}
                        {full && <span className="ml-2 rounded bg-amber/30 px-1.5 py-0.5 font-semibold text-night">Full</span>}
                        {r.hidden && ' (hidden from the public)'}
                      </p>
                    </div>
                    <label className="col-span-full flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] text-night @[44rem]:col-span-1">
                      <input
                        type="checkbox"
                        checked={open}
                        aria-label={`Take requests for ${what}`}
                        onChange={(e) => {
                          const next = e.target.checked
                          const key = `${r.id}:open`
                          type(key, next ? 'on' : 'off')
                          run(async () => ({ ...(await saveEventRegistration(r.id, { open: next })), reset: true }), { [key]: next ? 'on' : 'off' }, key)
                        }}
                        className="size-5 shrink-0 accent-sprint-deep"
                      />
                      {open ? 'Open' : 'Closed'}
                    </label>
                    <label className="grid gap-1">
                      <span className="text-[14px] font-semibold text-night/75 @[44rem]:sr-only">Places</span>
                      <input {...box(`${r.id}:max`, r.max, 'max', () => leave(r, 'max'))} inputMode="numeric" maxLength={4} placeholder="No limit" aria-label={`Places in ${what}`} className={CONTROL} />
                    </label>
                    {r.relay ? (
                      <span className="self-end pb-2.5 text-[14px] text-muted-foreground @[44rem]:self-center @[44rem]:pb-0">Teams have none</span>
                    ) : (
                      <label className="grid gap-1">
                        <span className="text-[14px] font-semibold text-night/75 @[44rem]:sr-only">Entry standard</span>
                        <input {...box(`${r.id}:standard`, r.standard, 'standard', () => leave(r, 'standard'))} inputMode="decimal" maxLength={10} placeholder={MARK_EXAMPLE[r.kind]} aria-label={`Entry standard for ${what}`} className={CONTROL} />
                      </label>
                    )}
                    {problem && (
                      <p role="alert" className="col-span-full text-[15px] font-medium text-destructive">
                        {problem}
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
