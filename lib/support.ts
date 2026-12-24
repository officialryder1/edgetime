export const SUPPORT_EMAIL = 'premauxedgetime@gmail.com'

/** Opens an email to EdgeTime with the subject filled in. */
export function supportHref(subject: string): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`
}
