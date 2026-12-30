'use client'

import { useState } from 'react'
import { EventPicker, type PickEvent } from '@/components/competitions/event-picker'
import { Select } from '@/components/ui/select'
import type { Category } from '@/lib/competition-roles'

/**
 * What a referee or chief judge is for: all events, or a category from the dropdown and then every event of it or the ones ticked.
 * `current` and `groups`: what they have now, both null for all. `start`: the category to open on, after an error. `several`: offer categories together, for someone who has two.
 */
export function OfficialEvents({ events, categories, current, groups, start, several, error }: { events: PickEvent[]; categories: readonly Category[]; current: string[] | null; groups: string[] | null; start?: string; several?: boolean; error?: string }) {
  const [everything] = useState(!current && !groups)
  const every = (c: Category) => c.kinds.every((k) => groups?.includes(k))
  // A kind they have whole, inside a category they do not, shows as its events ticked.
  const own = (c: Category) => events.filter((e) => c.kinds.includes(e.kind) && (current?.includes(e.id) || groups?.includes(e.kind))).map((e) => e.id)
  const has = categories.filter((c) => every(c) || own(c).length > 0)
  const [kind, setKind] = useState<string>(start || (everything ? 'all' : has.length === 1 ? has[0]!.value : 'several'))
  const initial = (c: Category) => (everything || every(c) ? null : own(c))
  return (
    <div className="grid gap-4">
      <label className="grid gap-1.5 sm:max-w-xs">
        <span className="text-[15px] font-semibold text-night">Category</span>
        <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All events</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
          {several && <option value="several">More than one category</option>}
        </Select>
      </label>
      {categories.filter((c) => kind === c.value || kind === 'several').map((c) => {
        const now = initial(c)
        // A category they did not have starts at every event of it, unless several are shown side by side.
        return <EventPicker key={`${kind} ${c.value}`} category={c} canBeNone={kind === 'several'} events={events} initial={kind !== 'several' && now?.length === 0 && !error ? null : now} />
      })}
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
