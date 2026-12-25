'use client'

// One attempt or bar: type the mark, or click the box and pick a letter from its list, as in Roster. The unit stands
// beside the number. Arrow keys open the list and move in it, Enter picks, Escape closes it.
import { useId, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent } from 'react'
import { CONTROL } from '@/components/competitions/use-boxes'
import type { Choice } from '@/lib/field'
import { cn } from '@/lib/utils'

export function AttemptBox({ choices, unit, onPick, className, ...input }: ComponentProps<'input'> & { value: string; choices: Choice[]; unit: string; onPick: (value: string, box: HTMLInputElement) => void }) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState<{ up: boolean; x: number } | null>(null)
  const [active, setActive] = useState(-1)
  const wide = choices.length > 5

  const show = (at: number) => {
    const r = ref.current!.getBoundingClientRect()
    const room = document.documentElement.clientWidth
    const width = Math.min(wide ? 320 : 208, room - 24)
    // Under the box, moved left as far as needed to stay on the screen.
    setOpen({ up: r.bottom + 260 > window.innerHeight && r.top > 330, x: Math.min(0, room - 12 - width - r.left) })
    setActive(at)
  }
  const pick = (value: string) => {
    setOpen(null)
    onPick(value, ref.current!)
  }
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      if (!open) return show(step === 1 ? 0 : choices.length - 1)
      return setActive((active + step + choices.length) % choices.length)
    }
    if (e.key === 'Escape' && open) return setOpen(null)
    if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault()
      return pick(choices[active]!.value)
    }
    if (e.key === 'Enter') setOpen(null)
    input.onKeyDown?.(e)
  }

  return (
    <span className="relative block">
      <input
        {...input}
        ref={ref}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open !== null}
        aria-controls={`${id}-list`}
        aria-autocomplete="none"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(null) : show(-1))}
        onChange={(e) => {
          setOpen(null)
          input.onChange?.(e)
        }}
        onBlur={(e) => {
          setOpen(null)
          input.onBlur?.(e)
        }}
        onKeyDown={keys}
        className={cn(CONTROL, className)}
      />
      <Unit show={Boolean(unit) && /^\d/.test(input.value)}>{unit}</Unit>
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Pick instead of typing"
          // Keeps the box in focus, so what was typed is not saved half-way.
          onPointerDown={(e: PointerEvent) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          style={{ left: open.x }}
          className={cn(
            'absolute z-30 grid rounded-md border border-border bg-line p-1 text-left shadow-[0_18px_40px_-20px_rgba(12,30,48,.6)]',
            wide ? 'w-80 max-w-[calc(100vw-1.5rem)] grid-flow-col grid-cols-2 grid-rows-5' : 'w-52',
            open.up ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          {choices.map((c, i) => (
            <li
              key={c.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(c.value)}
              className={cn('flex min-h-11 cursor-default select-none items-center gap-2.5 rounded-sm px-2.5', i === active && 'bg-ice')}
            >
              <span className="min-w-9 font-bold uppercase text-night">{c.value.replace('-', '–')}</span>
              <span className="text-[14px] leading-tight text-muted-foreground">{c.label}</span>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}

/** "m" or "m/s" at the end of a box that holds a number. */
export function Unit({ show, children }: { show: boolean; children: string }) {
  if (!show) return null
  return (
    <span aria-hidden className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center text-[13px] text-muted-foreground @[44rem]:right-1 @[44rem]:text-[11px]">
      {children}
    </span>
  )
}
