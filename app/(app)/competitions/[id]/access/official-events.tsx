'use client'

import { useState } from 'react'
import { EventPicker, type PickEvent } from '@/components/competitions/event-picker'
import { Select } from '@/components/ui/select'
import { EVENT_KINDS } from '@/lib/competition-roles'

/**
 * What an event official is for: all events, or a category from the dropdown and then every event of it or the ones ticked.
 * `current` and `groups`: what they have now, both null for all. `start`: the category to open on, after an error. `several`: offer categories together, for someone who has two.
 */
export function OfficialEvents({ events, current, groups, start, several, error }: { events: PickEvent[]; current: string[] | null; groups: string[] | null; start?: string; several?: boolean; error?: string }) {
  const [everything] = useState(!current && !groups)
  const has = EVENT_KINDS.filter((k) => groups?.includes(k.value) || events.some((e) => e.kind === k.value && current?.includes(e.id)))
  const [kind, setKind] = useState<string>(start || (everything ? 'all' : has.length === 1 ? has[0]!.value : 'several'))
  const initial = (k: string) => (everything || groups?.includes(k) ? null : events.filter((e) => e.kind === k && current?.includes(e.id)).map((e) => e.id))
  return (
    <div className="grid gap-4">
      <label className="grid gap-1.5 sm:max-w-xs">
        <span className="text-[15px] font-semibold text-night">Category</span>
        <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All events</option>
          {EVENT_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
          {several && <option value="several">More than one category</option>}
        </Select>
      </label>
      {EVENT_KINDS.filter((k) => kind === k.value || kind === 'several').map((k) => {
        const now = initial(k.value)
        // A category they did not have starts at every event of it, unless several are shown side by side.
        return <EventPicker key={`${kind} ${k.value}`} kind={k.value} canBeNone={kind === 'several'} events={events} initial={kind !== 'several' && now?.length === 0 && !error ? null : now} />
      })}
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
