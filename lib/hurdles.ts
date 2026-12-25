// How high the hurdles are, and which events make up a decathlon or heptathlon.
import type { EventSex } from '@/lib/events'

export const HURDLE_MIN = 30
export const HURDLE_MAX = 110

export type AgeRange = { min_age: number | null; max_age: number | null }
/** What EventFacts needs to know about an event. */
export type EventFactsOf = { code: string; sex: EventSex; ages: AgeRange | null; hurdleCm: number | null }

type Band = 'U12' | 'U14' | 'U16' | 'U18' | 'U20' | 'Senior'
type Heights = Partial<Record<Band, number>>

// World Athletics and UK Athletics rules for 2026 (Rule 22), as printed in Scottish Athletics' 2026 hurdle table; 60m and
// shorter as in Athletics Australia's table. In centimetres. A distance an age group does not normally run has no height.
const SHORT: Heights[] = [{ U12: 68.5, U14: 76.2, U16: 84 }, { U12: 68.5, U14: 68.5, U16: 76.2, U18: 76.2, U20: 84, Senior: 84 }]
const MEN_FULL: Heights = { U18: 91.4, U20: 99.1, Senior: 106.7 }
const STANDARD: Record<string, { men: Heights; women: Heights }> = {
  ...Object.fromEntries(['40mH', '50mH', '55mH', '60mH'].map((code) => [code, { men: { ...SHORT[0], ...MEN_FULL }, women: SHORT[1]! }])),
  '80mH': { men: SHORT[0]!, women: { U12: 68.5, U14: 68.5, U16: 76.2 } },
  '100mH': { men: SHORT[0]!, women: SHORT[1]! },
  '110mH': { men: MEN_FULL, women: {} },
  '200mH': { men: { U14: 76.2, U16: 76.2 }, women: { U14: 68.5, U16: 76.2 } },
  '300mH': { men: { U16: 76.2, U18: 84, U20: 91.4, Senior: 91.4 }, women: { U16: 76.2, U18: 76.2, U20: 76.2, Senior: 76.2 } },
  '400mH': { men: { U18: 84, U20: 91.4, Senior: 91.4 }, women: { U18: 76.2, U20: 76.2, Senior: 76.2 } },
}

// World Masters Athletics, from 1 January 2026: the youngest age each height starts at, oldest first.
const MASTERS = {
  men: { short: [[80, 68.6], [70, 76.2], [60, 84], [50, 91.4], [35, 99.1]], long: [[70, 68.6], [60, 76.2], [50, 84], [35, 91.4]] },
  women: { short: [[60, 68.6], [40, 76.2], [35, 84]], long: [[60, 68.6], [35, 76.2]] },
} as const
const LONG = new Set(['200mH', '300mH', '400mH'])

const band = (max: number | null): Band =>
  max === null || max > 19 ? 'Senior' : max > 17 ? 'U20' : max > 15 ? 'U18' : max > 13 ? 'U16' : max > 11 ? 'U14' : 'U12'

/** The usual height in centimetres, or null when there is none: mixed races, no age group, a distance that age does not run. */
export function standardHurdle(code: string, sex: EventSex, ages: AgeRange | null): number | null {
  const table = STANDARD[code]
  if (!table || sex === 'mixed' || !ages) return null
  const from = ages.min_age
  if (from !== null && from >= 35) return MASTERS[sex][LONG.has(code) ? 'long' : 'short'].find(([age]) => from >= age)![1]
  return table[sex][band(ages.max_age)] ?? null
}

export const isHurdles = (code: string) => code in STANDARD

/** "106.7 cm". */
export const heightText = (cm: number) => `${cm.toFixed(1)} cm`

/** Hurdle heights are typed in centimetres. Empty means the standard height (null); undefined is not a height. */
export function parseHurdle(raw: string): number | null | undefined {
  if (raw === '') return null
  if (!/^\d{2,3}([.,]\d)?$/.test(raw)) return undefined
  const cm = Number(raw.replace(',', '.'))
  return cm >= HURDLE_MIN && cm <= HURDLE_MAX ? cm : undefined
}

// The World Athletics order (Rule 39). shortcut: the client is sending their own list; change it here when it comes.
const COMBINED: Record<string, { name: string; hurdles?: string }[][]> = {
  Dec: [
    [{ name: '100m' }, { name: 'long jump' }, { name: 'shot put' }, { name: 'high jump' }, { name: '400m' }],
    [{ name: '110m hurdles', hurdles: '110mH' }, { name: 'discus throw' }, { name: 'pole vault' }, { name: 'javelin throw' }, { name: '1500m' }],
  ],
  Hep: [
    [{ name: '100m hurdles', hurdles: '100mH' }, { name: 'high jump' }, { name: 'shot put' }, { name: '200m' }],
    [{ name: 'long jump' }, { name: 'javelin throw' }, { name: '800m' }],
  ],
}

/** The events of a decathlon or heptathlon, day by day, with this age group's hurdle height. Null for any other event. */
export function combinedDays(code: string, sex: EventSex, ages: AgeRange | null): string[][] | null {
  return (
    COMBINED[code]?.map((day) =>
      day.map((e) => {
        const cm = e.hurdles ? standardHurdle(e.hurdles, sex, ages) : null
        return cm === null ? e.name : `${e.name} (${heightText(cm)})`
      }),
    ) ?? null
  )
}
