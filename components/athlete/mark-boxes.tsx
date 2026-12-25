'use client'

import { useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { MARK_LABEL, readMark, type MarkBox, type MarkEvent } from '@/lib/registration-marks'
import { MARK_EXAMPLE } from '@/lib/results'
import { cn } from '@/lib/utils'

/** The bests or seed mark the organizer asks for, for one ticked event. The browser holds the form while one can't be read. */
export function MarkBoxes({ name, boxes, event, what }: { name: string; boxes: MarkBox[]; event: MarkEvent; what: string }) {
  const [problems, setProblems] = useState<Partial<Record<MarkBox, string>>>({})
  const check = (box: MarkBox, el: HTMLInputElement) => {
    const read = readMark(el.value, box, event)
    el.setCustomValidity(read.ok ? '' : read.message)
    return read.ok ? undefined : read.message
  }
  return (
    <div className="flex w-full flex-wrap gap-3">
      {boxes.map((box) => (
        <label key={box} className="grid w-44 content-start gap-1">
          <span className="text-[14px] font-semibold text-night">{MARK_LABEL[box]}</span>
          <Input
            name={`${box}:${name}`}
            aria-label={`${MARK_LABEL[box]}, ${what}`}
            inputMode={event.result_type === 'time' ? 'text' : 'decimal'}
            autoComplete="off"
            maxLength={10}
            placeholder={MARK_EXAMPLE[event.result_type]}
            aria-invalid={problems[box] ? true : undefined}
            onChange={(e) => {
              check(box, e.target)
              setProblems((p) => ({ ...p, [box]: undefined }))
            }}
            onBlur={(e) => setProblems({ ...problems, [box]: check(box, e.target) })}
          />
          {problems[box] && (
            <span role="alert" className="text-[14px] font-medium text-destructive">
              {problems[box]}
            </span>
          )}
        </label>
      ))}
    </div>
  )
}

/** One event to tick on the Register page; its mark boxes open under it once ticked. */
export function AskRow({ id, disabled, boxes, event, what, children }: { id: string; disabled: boolean; boxes: MarkBox[]; event: MarkEvent; what: string; children: ReactNode }) {
  const [ticked, setTicked] = useState(false)
  return (
    <div className="flex-1">
      <label className={cn('flex items-center gap-4', disabled ? 'opacity-60' : 'cursor-pointer')}>
        <input type="checkbox" name="event" value={id} disabled={disabled} checked={ticked} onChange={(e) => setTicked(e.target.checked)} className="size-5 shrink-0 accent-sprint-deep" />
        {children}
      </label>
      {ticked && boxes.length > 0 && (
        <div className="mt-3 pl-9">
          <MarkBoxes name={id} boxes={boxes} event={event} what={what} />
          <p className="mt-1.5 text-[14px] text-muted-foreground">Leave a box empty if you don’t have one.</p>
        </div>
      )}
    </div>
  )
}
