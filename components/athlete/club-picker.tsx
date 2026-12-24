'use client'

import { ChevronDown } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Field } from '@/components/ui/field'
import { CLUB_NAME_MAX, findClubs } from '@/lib/clubs'
import { cn } from '@/lib/utils'

type Props = { name: string; label: string; hint?: string; clubs: string[]; defaultValue?: string; error?: string }

/** Pick a club or school from the shared list, or type one that is missing: saving the form adds it. */
export function ClubPicker({ name, label, hint, clubs, defaultValue = '', error }: Props) {
  const [value, setValue] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()
  const typed = value.trim().replace(/\s+/g, ' ')
  const { shown, exact } = findClubs(clubs, value)
  // Once a club is chosen, opening the list again shows every club, not only that one.
  const names = exact === typed && typed ? clubs : shown
  const options = [...names.map((n) => ({ value: n, text: n })), ...(typed && !exact ? [{ value: typed, text: `Add “${typed}”` }] : [])]

  function toggle(next: boolean) {
    setOpen(next)
    setActive(-1)
  }
  function choose(club: string) {
    setValue(club)
    toggle(false)
  }
  function move(step: number) {
    if (!open) return toggle(true)
    const next = (active + step + options.length) % options.length
    setActive(next)
    box.current?.querySelectorAll('[role=option]')[next]?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div ref={box} className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && toggle(false)}>
      <Field
        name={name}
        label={label}
        hint={hint}
        error={error}
        maxLength={CLUB_NAME_MAX}
        placeholder="Search the list or type a name"
        autoComplete="off"
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onClick={() => toggle(true)}
        onChange={(e) => {
          setValue(e.target.value)
          toggle(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (options.length) move(e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1)
          } else if (e.key === 'Escape' && open) toggle(false)
          else if (e.key === 'Enter' && open && options[active]) {
            e.preventDefault()
            choose(options[active].value)
          }
        }}
        trailing={
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? 'Close the list of clubs' : 'Open the list of clubs'}
            onClick={() => toggle(!open)}
            className="grid size-11 place-items-center rounded-md text-night"
          >
            <ChevronDown aria-hidden="true" className={cn('size-5', open && 'rotate-180')} />
          </button>
        }
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Clubs and schools"
        hidden={!open || options.length === 0}
        // Keeps the focus in the field while the list is clicked or scrolled.
        onMouseDown={(e) => e.preventDefault()}
        className="absolute inset-x-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-border bg-line shadow-lg"
      >
        {options.map((o, i) => (
          <li
            key={o.text}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={o.value === typed}
            onClick={() => choose(o.value)}
            className={cn(
              'flex min-h-11 cursor-pointer items-center border-b border-border px-3 py-2 text-[16px] text-night last:border-b-0 hover:bg-ice',
              (i === active || o.value === exact) && 'bg-ice',
              o.text !== o.value && 'font-semibold text-sprint-deep',
            )}
          >
            <span className="min-w-0 break-words">{o.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
