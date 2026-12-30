'use client'

import { useState } from 'react'
import { GenderText } from '@/components/ui/gender-text'
import type { Category, EventKind } from '@/lib/competition-roles'

export type PickEvent = { id: string; kind: EventKind; label: string }

const CHOICE =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-[16px] text-night hover:bg-ice/60 has-[:checked]:bg-ice has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sprint-deep'

/**
 * Every event of the meet, or the ones ticked: `scope` and `event_ids` in the form around it. With `category`, only its
 * events, as `scope_track` and `event_ids_track`. `initial`: null for every event. `canBeNone`: an empty one is a choice.
 */
export function EventPicker({ events: all, category, canBeNone, initial, error }: { events: PickEvent[]; category?: Category; canBeNone?: boolean; initial: string[] | null; error?: string }) {
  const [scope, setScope] = useState(initial === null ? 'all' : canBeNone && initial.length === 0 ? 'none' : 'some')
  const events = category ? all.filter((e) => category.kinds.includes(e.kind)) : all
  const suffix = category ? `_${category.value}` : ''
  const word = category ? `${category.value} event` : 'event'
  const some = scope === 'some'
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-[15px] font-semibold text-night">Which {word}s?</legend>
      <div className="flex flex-wrap gap-1">
        {canBeNone && (
          <label className={CHOICE}>
            <input type="radio" name={`scope${suffix}`} value="none" checked={scope === 'none'} onChange={() => setScope('none')} className="size-4 accent-sprint-deep" />
            None
          </label>
        )}
        <label className={CHOICE}>
          <input type="radio" name={`scope${suffix}`} value="all" checked={scope === 'all'} onChange={() => setScope('all')} className="size-4 accent-sprint-deep" />
          Every {word}
        </label>
        <label className={CHOICE}>
          <input type="radio" name={`scope${suffix}`} value="some" checked={some} onChange={() => setScope('some')} disabled={events.length === 0} className="size-4 accent-sprint-deep" />
          Only the events I pick
        </label>
      </div>
      {events.length === 0 && <p className="text-[15px] text-muted-foreground">Add {word}s to the meet first, then you can pick some here.</p>}
      {some && (
        <div className="grid max-h-80 gap-0.5 overflow-y-auto rounded-md border border-border bg-line p-1.5 [scrollbar-width:thin] sm:grid-cols-2">
          {events.map((e) => (
            <label key={e.id} className={CHOICE}>
              <input type="checkbox" name={`event_ids${suffix}`} value={e.id} defaultChecked={initial?.includes(e.id)} className="size-5 shrink-0 accent-sprint-deep" />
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
