'use client'

import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { Field } from '@/components/ui/field'

type PasswordFieldProps = Omit<ComponentProps<typeof Field>, 'type' | 'trailing'>

/** Password input with a show/hide toggle (hidden by default). */
export function PasswordField({ id, name, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  const inputId = id ?? name

  return (
    <Field
      {...props}
      id={inputId}
      name={name}
      type={visible ? 'text' : 'password'}
      // Stop browsers and phone keyboards from autocorrecting a visible password.
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-controls={inputId}
          aria-pressed={visible}
          className="grid size-10 place-items-center rounded-md text-muted-foreground transition-colors hover:text-night focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      }
    />
  )
}
