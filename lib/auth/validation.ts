// Small, dependency-free validators for auth and account forms. Always run on the server;
// HTML attributes on the inputs give the same rules to the browser for quick feedback.

export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 72 // bcrypt only uses the first 72 bytes
export const NAME_MAX = 200

/** A database id. Checked before an id from a form or the address reaches a query. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[0-9 ()-]{7,20}$/ // same rule as the profiles.phone check constraint

export type FieldErrors = Partial<Record<string, string>>

export function text(form: FormData, name: string): string {
  const value = form.get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function validateEmail(email: string): string | undefined {
  if (!email) return 'Enter your email address.'
  if (email.length > 254 || !EMAIL.test(email)) return 'Enter a valid email address, like name@example.com.'
}

export function validateNewPassword(password: string): string | undefined {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`
  if (new TextEncoder().encode(password).length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`
}

/** Changing a password while signed in: the current one, then the new one typed twice. */
export function validatePasswordChange(current: string, next: string, repeat: string): FieldErrors {
  const password = validateNewPassword(next) ?? (next === current ? 'Your new password must be different from the current one.' : undefined)
  return {
    current: current ? undefined : 'Enter your current password.',
    password,
    repeat: !password && repeat !== next ? 'The two new passwords are not the same.' : undefined,
  }
}

export function validateFullName(name: string): string | undefined {
  if (name.length < 2) return 'Enter your full name.'
  if (name.length > NAME_MAX) return `Use at most ${NAME_MAX} characters.`
}

export function validatePhone(phone: string): string | undefined {
  if (phone && !PHONE.test(phone)) return 'Enter a phone number with digits only, for example +234 803 000 0000.'
}

/**
 * Only same-site paths are allowed as a post-login destination (prevents open redirects). '' means none was given:
 * the landing page then depends on the person and the address.
 */
export function safeNextPath(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  // Browsers drop tabs and line breaks from addresses, so "/<tab>/evil.com" becomes "//evil.com". Resolve the path the
  // way a browser would and keep it only if it stays on this site.
  const base = 'https://same-site.invalid'
  try {
    if (new URL(value, base).origin !== base) return fallback
  } catch {
    return fallback
  }
  return value
}

/** Request header the proxy fills with the page's path and query, for layouts that cannot see the address. */
export const PATH_HEADER = 'x-edgetime-path'
