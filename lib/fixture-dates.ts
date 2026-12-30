// Dates for competition listings, counted in the venue's own calendar.

type Span = { startsAt: string; endsAt: string; timeZone: string }

export const localDate = (iso: string, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(iso))
export const dayNumber = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000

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

/** Meets still to finish, soonest first, and finished ones, latest first. */
export function splitMeets<T extends Span>(meets: T[], now: Date): { upcoming: T[]; finished: T[] } {
  const at = (iso: string) => new Date(iso).getTime()
  return {
    upcoming: meets.filter((m) => at(m.endsAt) >= now.getTime()).sort((a, b) => at(a.startsAt) - at(b.startsAt)),
    finished: meets.filter((m) => at(m.endsAt) < now.getTime()).sort((a, b) => at(b.endsAt) - at(a.endsAt)),
  }
}

/** Time left to the start: "Starts in 39 days 4 hours", and on the last day "Starts in 23h 14m 05s". */
export function countdown(f: Span, now: Date): string {
  const s = Math.max(0, Math.floor((new Date(f.startsAt).getTime() - now.getTime()) / 1000))
  const days = Math.floor(s / 86_400)
  const hours = Math.floor(s / 3600) % 24
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  if (days > 0) return `Starts in ${count(days, 'day')}${hours ? ` ${count(hours, 'hour')}` : ''}`
  const two = (n: number) => String(n).padStart(2, '0')
  return `Starts in ${hours}h ${two(Math.floor(s / 60) % 60)}m ${two(s % 60)}s`
}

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
