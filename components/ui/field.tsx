import type { ComponentProps, ReactNode } from 'react'
import { Input } from '@/components/ui/input'

type FieldProps = ComponentProps<typeof Input> & {
  name: string
  label: string
  hint?: ReactNode
  error?: string
}

/** Label + input + hint + error, wired together for screen readers. */
export function Field({ name, label, hint, error, id = name, ...input }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[15px] font-semibold text-night">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <Input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        {...input}
      />
      {error && (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-[15px] text-destructive'
          : 'rounded-md border border-sprint-deep/25 bg-ice px-4 py-3 text-[15px] text-night'
      }
    >
      {children}
    </div>
  )
}
