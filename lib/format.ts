// Dates and times shown to people. Fixed to West Africa Time until users can pick a time zone,
// so the server and the browser always render the same text.
const TIME_ZONE = 'Africa/Lagos'

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TIME_ZONE })
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: TIME_ZONE })
const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: TIME_ZONE })

/** 14 Dec 2026 */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso))
}

/** 16:11:18 */
export function formatTime(iso: string): string {
  return timeFmt.format(new Date(iso))
}

/** Mon, 14 Dec 2026: used to group log entries by day. */
export function formatDay(iso: string): string {
  return dayFmt.format(new Date(iso))
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}
