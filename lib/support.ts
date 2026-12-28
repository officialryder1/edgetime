export const SUPPORT_EMAIL = 'premauxedgetime@gmail.com'
export const HOST_SUBJECT = 'Host a meet on EdgeTime'

/** Opens an email to EdgeTime with the subject filled in. */
export function supportHref(subject: string): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`
}
