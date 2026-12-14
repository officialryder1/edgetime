import type { FieldErrors } from '@/lib/auth/validation'

/** What a form's server action returns to useActionState. */
export type FormState = {
  status: 'idle' | 'error' | 'success'
  message?: string
  fieldErrors?: FieldErrors
  /** Echo of non-secret inputs so the form keeps them after a failed submit. */
  values?: Record<string, string>
}

export const IDLE: FormState = { status: 'idle' }
