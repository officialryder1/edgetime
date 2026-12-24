// Dates for competition listings, counted in the venue's own calendar.

type Span = { startsAt: string; endsAt: string; timeZone: string }

const localDate = (iso: string, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(iso))
const dayNumber = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000

/** "Day 2 of 3" for a competition that is on, counted in the venue's own calendar; null for a one-day meet. */
export function dayOf(f: Span, now: Date): string | null {
  const first = dayNumber(localDate(f.startsAt, f.timeZone))
  const total = dayNumber(localDate(f.endsAt, f.timeZone)) - first + 1
  if (total <= 1) return null
  const today = dayNumber(localDate(now.toISOString(), f.timeZone)) - first + 1
  return `Day ${Math.min(Math.max(today, 1), total)} of ${total}`
}

/** Whether the competition is on at this moment. */
export const isOn = (f: Span, now: Date) => new Date(f.startsAt) <= now && now <= new Date(f.endsAt)

/** Whether any day of the competition, in the venue's calendar, falls between two days (YYYY-MM-DD, '' is no limit). */
export const overlapsDays = (f: Span, from: string, to: string) =>
  (!from || localDate(f.endsAt, f.timeZone) >= from) && (!to || localDate(f.startsAt, f.timeZone) <= to)

/** "6 Mar" or "6 to 7 Mar" or "30 Mar to 2 Apr", in the venue's time zone; `year` adds the year it ends in. */
export function dateSpan(f: Span, year = false): string {
  if (year) return `${dateSpan(f)} ${localDate(f.endsAt, f.timeZone).slice(0, 4)}`
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: f.timeZone }).format(new Date(iso))
  const a = localDate(f.startsAt, f.timeZone)
  const b = localDate(f.endsAt, f.timeZone)
  if (a === b) return fmt(f.startsAt, { day: 'numeric', month: 'short' })
  if (a.slice(0, 7) === b.slice(0, 7)) return `${fmt(f.startsAt, { day: 'numeric' })} to ${fmt(f.endsAt, { day: 'numeric', month: 'short' })}`
  return `${fmt(f.startsAt, { day: 'numeric', month: 'short' })} to ${fmt(f.endsAt, { day: 'numeric', month: 'short' })}`
}

/** The day of the month and the short month of the start, for the date chip on a card. */
export function startDayMonth(f: Span): { day: string; month: string } {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: f.timeZone }).format(new Date(f.startsAt))
  return { day: fmt({ day: 'numeric' }), month: fmt({ month: 'short' }) }
}
