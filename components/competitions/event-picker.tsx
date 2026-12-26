'use client'

import { useState } from 'react'
import { GenderText } from '@/components/ui/gender-text'

export type PickEvent = { id: string; label: string }

const CHOICE =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-[16px] text-night hover:bg-ice/60 has-[:checked]:bg-ice has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sprint-deep'

/** Every event of the meet, or the ones ticked: `scope` and `event_ids` in the form around it. `initial`: null for every event. */
export function EventPicker({ events, initial, error }: { events: PickEvent[]; initial: string[] | null; error?: string }) {
  const [some, setSome] = useState(initial !== null)
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-[15px] font-semibold text-night">Which events?</legend>
      <div className="flex flex-wrap gap-1">
        <label className={CHOICE}>
          <input type="radio" name="scope" value="all" checked={!some} onChange={() => setSome(false)} className="size-4 accent-sprint-deep" />
          Every event
        </label>
        <label className={CHOICE}>
          <input type="radio" name="scope" value="some" checked={some} onChange={() => setSome(true)} disabled={events.length === 0} className="size-4 accent-sprint-deep" />
          Only the events I pick
        </label>
      </div>
      {events.length === 0 && <p className="text-[15px] text-muted-foreground">Add events to the meet first, then you can pick some here.</p>}
      {some && (
        <div className="grid max-h-80 gap-0.5 overflow-y-auto rounded-md border border-border bg-line p-1.5 [scrollbar-width:thin] sm:grid-cols-2">
          {events.map((e) => (
            <label key={e.id} className={CHOICE}>
              <input type="checkbox" name="event_ids" value={e.id} defaultChecked={initial?.includes(e.id)} className="size-5 shrink-0 accent-sprint-deep" />
              <span className="min-w-0">
                <GenderText>{e.label}</GenderText>
              </span>
            </label>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
