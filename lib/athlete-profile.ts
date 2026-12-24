// Reading an athlete's details (onboarding, and the athletes a coach adds): names, date of birth from three selects,
// sex, an optional club or school, and the country they represent.
import type { FieldErrors } from '@/lib/auth/validation'
import { clubError } from '@/lib/clubs'
import { COUNTRY_CODE_SET } from '@/lib/orgs'

export const NAME_MAX = 60

export type OnboardingValues = {
  first_name: string
  last_name: string
  dob_day: string
  dob_month: string
  dob_year: string
  sex: string
  club: string
  country: string
}

/** A saved athlete as the form and the read-only list take it. */
export function toValues(a: { first_name: string; last_name: string; date_of_birth: string | null; sex: string; club: string | null; country_code: string | null }): OnboardingValues {
  const [y = '', m = '', d = ''] = (a.date_of_birth ?? '').split('-')
  return { first_name: a.first_name, last_name: a.last_name, dob_day: String(Number(d)), dob_month: String(Number(m)), dob_year: y, sex: a.sex, club: a.club ?? '', country: a.country_code ?? '' }
}

const get = (form: FormData, key: string) => {
  const v = form.get(key)
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
}

/** Checks the answers; on success gives the row to save (date as YYYY-MM-DD). */
export function readOnboarding(form: FormData, today = new Date()) {
  const values: OnboardingValues = {
    first_name: get(form, 'first_name'),
    last_name: get(form, 'last_name'),
    dob_day: get(form, 'dob_day'),
    dob_month: get(form, 'dob_month'),
    dob_year: get(form, 'dob_year'),
    sex: get(form, 'sex'),
    club: get(form, 'club'),
    country: get(form, 'country').toUpperCase(),
  }
  const name = (v: string) => (!v ? 'Enter this name.' : v.length > NAME_MAX ? `Use at most ${NAME_MAX} characters.` : undefined)
  const [d, m, y] = [values.dob_day, values.dob_month, values.dob_year].map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  // A day that does not exist in that month (31 April) rolls over, so it no longer reads back the same.
  const real = Number.isInteger(y) && y! >= 1900 && date.getUTCFullYear() === y && date.getUTCMonth() === m! - 1 && date.getUTCDate() === d
  const dob = !values.dob_day || !values.dob_month || !values.dob_year
    ? 'Choose the day, month and year.'
    : !real
      ? 'That date does not exist.'
      : date > today
        ? 'That date is in the future.'
        : undefined

  const fieldErrors: FieldErrors = {
    first_name: name(values.first_name),
    last_name: name(values.last_name),
    dob,
    sex: values.sex === 'female' || values.sex === 'male' ? undefined : 'Choose one.',
    club: values.club ? clubError(values.club) : undefined,
    country: COUNTRY_CODE_SET.has(values.country) ? undefined : 'Choose a country.',
  }
  if (Object.values(fieldErrors).some(Boolean)) return { ok: false as const, fieldErrors, values }
  return {
    ok: true as const,
    values,
    row: {
      first_name: values.first_name,
      last_name: values.last_name,
      date_of_birth: date.toISOString().slice(0, 10),
      sex: values.sex as 'female' | 'male',
      club: values.club || null,
      country_code: values.country,
    },
  }
}
