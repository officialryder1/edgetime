// The filters of the public meet list, kept in the address (/results?country=NG&from=2027-01-01) so a list can be shared.
import { COUNTRY_CODE_SET } from '@/lib/orgs'

export const SORTS = [
  { value: 'recent', label: 'Recent' },
  { value: 'oldest', label: 'From oldest' },
  { value: 'newest', label: 'From newest' },
] as const

export type MeetFilters = { q: string; country: string; sort: (typeof SORTS)[number]['value']; from: string; to: string; entries: '' | 'open' }

export const QUICK_RANGES = ['Previous month', 'Previous week', 'Today', 'Next week', 'Next month'] as const

/** A real calendar day this century; date boxes also report half-typed years such as 0002. */
function day(value: string): string {
  if (!/^20\d\d-\d\d-\d\d$/.test(value)) return ''
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : ''
}

/** Filters out of an address or a form; anything unknown is left out, and dates the wrong way round are swapped. */
export function readFilters(get: (name: string) => unknown): MeetFilters {
  const text = (name: string) => {
    const v = get(name)
    return typeof v === 'string' ? v.trim() : ''
  }
  const country = text('country')
  const [from, to] = [day(text('from')), day(text('to'))]
  const swap = from && to && from > to
  return {
    q: text('q').slice(0, 60),
    country: COUNTRY_CODE_SET.has(country) ? country : '',
    sort: SORTS.find((s) => s.value === text('sort'))?.value ?? 'recent',
    from: swap ? to : from,
    to: swap ? from : to,
    entries: text('entries') === 'open' ? 'open' : '',
  }
}

export function filtersHref(f: MeetFilters): string {
  const set = Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'recent'))
  return set.length ? `/results?${new URLSearchParams(set)}` : '/results'
}

/** The dates of a quick link, counted from `today` (YYYY-MM-DD). A month from 31 January is the last day of February. */
export function quickRange(name: (typeof QUICK_RANGES)[number], today: string): { from: string; to: string } {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number]
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const days = (n: number) => iso(Date.UTC(y, m - 1, d + n))
  const months = (n: number) => iso(Date.UTC(y, m - 1 + n, Math.min(d, new Date(Date.UTC(y, m + n, 0)).getUTCDate())))
  switch (name) {
    case 'Previous month': return { from: months(-1), to: today }
    case 'Previous week': return { from: days(-7), to: today }
    case 'Today': return { from: today, to: today }
    case 'Next week': return { from: today, to: days(7) }
    case 'Next month': return { from: today, to: months(1) }
  }
}
