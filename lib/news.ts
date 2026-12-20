// News posts on a meet's page: limits shared by the form, the server action and the database checks.
export const POST_TITLE_MAX = 120
export const POST_BODY_MAX = 4000

/** "18 Dec 2026, 14:05" in the meet's own time zone, for when a post went up. */
export function postedAt(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(iso))
}
