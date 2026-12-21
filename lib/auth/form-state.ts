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

/** The save never reached EdgeTime (the phone is offline, or the server is down). The form keeps what was typed. */
export const NOT_REACHED = 'Nothing was saved: EdgeTime could not be reached. Check the connection and press Save again; what you typed is still here.'
const NO_DATABASE = 'Nothing was saved: EdgeTime could not reach its database just now. Press Save again; what you typed is still here.'
const REFUSED = 'Nothing was saved: the database refused this change. Reload the page, check the values and try again.'
const NOT_ON_LIST = 'Nothing was saved: an athlete here is no longer on the start list. Reload the page to see the current list.'

/**
 * Why a save failed, in words an official can act on. Only a refused permission (Postgres code 42501) says so;
 * other database codes are its own checks; anything without one (a timeout, a dropped connection) is worth retrying.
 */
export function saveErrorMessage(error: { code?: string; message: string }, notAllowed: string): string {
  if (error.code === '42501') return notAllowed
  if (error.message === 'not_on_start_list') return NOT_ON_LIST
  return /^[0-9A-Z]{5}$/.test(error.code ?? '') ? REFUSED : NO_DATABASE
}

/**
 * For useActionState: when the request itself fails (no connection), show NOT_REACHED and keep the typed values
 * instead of breaking the page. Only for actions that return a state rather than redirect.
 */
export function keepTypedOnFailure(action: (prev: FormState, form: FormData) => Promise<FormState>) {
  return async (prev: FormState, form: FormData): Promise<FormState> => {
    try {
      return await action(prev, form)
    } catch {
      const values: Record<string, string> = {}
      for (const [k, v] of form.entries()) if (typeof v === 'string') values[k] = v
      return { status: 'error', message: NOT_REACHED, values }
    }
  }
}
