'use client'

// When check-in opens and closes for each event, in minutes before its start. Boxes save on leaving; managers only.
import { ChevronDown } from 'lucide-react'
import { saveCheckInTimes } from '@/app/(app)/competitions/check-in-actions'
import { CONTROL, SaveNote, useBoxes } from '@/components/competitions/use-boxes'
import { Button } from '@/components/ui/button'
import { GenderText } from '@/components/ui/gender-text'
import type { CheckInEvent } from '@/lib/check-in'
import { cn } from '@/lib/utils'

const COLUMNS = '@[44rem]:grid-cols-[minmax(0,1fr)_8rem_8rem_13rem]'
const FIELDS = [
  { field: 'opens', label: 'Opens' },
  { field: 'closes', label: 'Closes' },
] as const

export function CheckInTimes({ competitionId, events }: { competitionId: string; events: CheckInEvent[] }) {
  const { drafts, setDrafts, errors, setErrors, note, saving, run, forget, box } = useBoxes(false)

  return (
    <details className="group @container mt-4 rounded-md border border-border bg-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-semibold text-night [&::-webkit-details-marker]:hidden">
        <span>
          Check-in times
          <span className="block text-[15px] font-normal text-muted-foreground">When check-in opens and closes for each event. Optional.</span>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground group-open:rotate-180" />
      </summary>
      <div className="border-t border-border px-5 pb-5 pt-4">
        <p className="max-w-[62ch] text-[15px] text-muted-foreground">
          Write minutes before the event starts, for example 60 and 15. The times move with the schedule. Empty means no limit. Outside these times call room referees and chief judges
          cannot check anyone in; the organizer and referees still can.
        </p>
        <form
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            run(
              () => saveCheckInTimes(competitionId, null, { opens: String(form.get('opens')), closes: String(form.get('closes')) }),
              {},
              undefined,
              // What was typed for one event gives way to what was just set for all.
              () => {
                setDrafts({})
                setErrors({})
              },
            )
          }}
        >
          {FIELDS.map(({ field, label }) => (
            <label key={field} className="grid gap-1 text-[14px] font-semibold text-night">
              {label}, minutes before
              <input name={field} inputMode="numeric" maxLength={4} autoComplete="off" placeholder="No limit" className={cn(CONTROL, 'w-36')} />
            </label>
          ))}
          <Button type="submit" variant="outline" disabled={saving}>
            Set for every event
          </Button>
        </form>

        <div className="mt-3 flex min-h-7 justify-end">
          <SaveNote saving={saving} note={note} />
        </div>
        <div aria-hidden className={cn('hidden gap-x-4 border-b-2 border-sprint pb-2 text-[14px] font-semibold text-night/75 @[44rem]:grid', COLUMNS)}>
          <span>Event</span>
          <span>Opens</span>
          <span>Closes</span>
          <span>Check-in</span>
        </div>
        <ol className="divide-y divide-border border-b border-border">
          {events.map((e) => {
            const problem = errors[`${e.id}:opens`] ?? errors[`${e.id}:closes`]
            return (
              <li key={e.id} className={cn('grid grid-cols-2 items-center gap-x-4 gap-y-2 py-3 @[44rem]:py-2', COLUMNS)}>
                <p className="col-span-full min-w-0 font-semibold text-night @[44rem]:col-span-1">
                  <GenderText>{e.label}</GenderText>
                </p>
                {FIELDS.map(({ field, label }) => {
                  const key = `${e.id}:${field}`
                  const saved = e[field] === null ? '' : String(e[field])
                  return (
                    <label key={field} className="grid gap-1">
                      <span className="text-[14px] font-semibold text-night/75 @[44rem]:sr-only">{label}</span>
                      <input
                        {...box(key, saved, field, () => {
                          const typed = drafts[key]?.trim()
                          if (typed === undefined) return
                          if (typed === saved) return forget(key)
                          run(() => saveCheckInTimes(competitionId, e.id, { [field]: typed }), { [key]: drafts[key]! }, key)
                        })}
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="No limit"
                        aria-label={`Check-in ${label.toLowerCase()}, minutes before ${e.label}`}
                        className={CONTROL}
                      />
                    </label>
                  )
                })}
                <p className="col-span-full text-[15px] text-muted-foreground @[44rem]:col-span-1">
                  {!e.startTime
                    ? 'Set a start time on Schedule first'
                    : e.opensText || e.closesText
                      ? [e.opensText && `from ${e.opensText}`, e.closesText && `until ${e.closesText}`].filter(Boolean).join(' ')
                      : 'Any time'}
                </p>
                {problem && (
                  <p role="alert" className="col-span-full text-[15px] font-medium text-destructive">
                    {problem}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </details>
  )
}
