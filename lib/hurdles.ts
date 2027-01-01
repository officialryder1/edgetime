// How high the hurdles are, how heavy the throws are, and which events make up a decathlon, heptathlon or pentathlon.
import type { EventSex } from '@/lib/events'

/** What World Athletics grades a marathon as. Since 2021 Silver and Bronze are both 'Label'; the older names stay for meets that use them. */
export const RACE_LABELS = [
  { value: 'none', name: 'No label' },
  { value: 'label', name: 'Label' },
  { value: 'elite', name: 'Elite Label' },
  { value: 'gold', name: 'Gold Label' },
  { value: 'platinum', name: 'Platinum Label' },
  { value: 'silver', name: 'Silver Label' },
  { value: 'bronze', name: 'Bronze Label' },
]
export const hasRaceLabel = (code: string) => code === 'Mar'

export const HURDLE_MIN = 30
export const HURDLE_MAX = 110
/** In grams; the heaviest is the 56 lb weight. The database checks the same. */
export const WEIGHT_MIN = 100
export const WEIGHT_MAX = 26000

export type AgeRange = { min_age: number | null; max_age: number | null }
/** What EventFacts needs to know about an event. */
export type EventFactsOf = {
  code: string
  sex: EventSex
  ages: AgeRange | null
  /** This meet's own hurdle height (cm) or throwing weight (g); null for the standard one. */
  size: number | null
  /** The marathon's label (RACE_LABELS); null when not chosen, and for every other event. */
  label: string | null
}

type Band = 'U12' | 'U14' | 'U16' | 'U18' | 'U20' | 'Senior'
type Heights = Record<Band, number>
type Runner = Exclude<EventSex, 'mixed'>

// World Athletics and UK Athletics rules for 2026 (Rule 22), as printed in Scottish Athletics' 2026 hurdle table; 60m and
// shorter as in Athletics Australia's table. In centimetres. At a distance an age group does not normally run, such as
// 110m for U16 men, this is the height that age group clears in its own sprint or long hurdles.
const SPRINT: Record<Runner, Heights> = {
  men: { U12: 68.5, U14: 76.2, U16: 84, U18: 91.4, U20: 99.1, Senior: 106.7 },
  women: { U12: 68.5, U14: 68.5, U16: 76.2, U18: 76.2, U20: 84, Senior: 84 },
}
const LONG_HURDLES: Record<Runner, Heights> = {
  men: { U12: 68.5, U14: 76.2, U16: 76.2, U18: 84, U20: 91.4, Senior: 91.4 },
  women: { U12: 68.5, U14: 68.5, U16: 76.2, U18: 76.2, U20: 76.2, Senior: 76.2 },
}

// World Masters Athletics, from 1 January 2026: the youngest age each height starts at, oldest first.
const MASTERS = {
  men: { short: [[80, 68.6], [70, 76.2], [60, 84], [50, 91.4], [35, 99.1]], long: [[70, 68.6], [60, 76.2], [50, 84], [35, 91.4]] },
  women: { short: [[60, 68.6], [40, 76.2], [35, 84]], long: [[60, 68.6], [35, 76.2]] },
} as const
const LONG = new Set(['200mH', '300mH', '400mH'])
const SHORT = new Set(['40mH', '50mH', '55mH', '60mH', '80mH', '100mH', '110mH'])

// Throwing weights in grams, U12 to Senior: UK Athletics' 2026 rules (the U18 and older ones are also World Athletics').
const BANDS: Band[] = ['U12', 'U14', 'U16', 'U18', 'U20', 'Senior']
const WEIGHTS: Record<string, Record<Runner, number[]>> = {
  SP: { men: [2000, 3000, 4000, 5000, 6000, 7260], women: [2000, 2720, 3000, 3000, 4000, 4000] },
  DT: { men: [750, 1000, 1250, 1500, 1750, 2000], women: [750, 750, 1000, 1000, 1000, 1000] },
  HT: { men: [2000, 3000, 4000, 5000, 6000, 7260], women: [2000, 2000, 3000, 3000, 4000, 4000] },
  JT: { men: [400, 500, 600, 700, 800, 800], women: [400, 400, 500, 500, 600, 600] },
}
// World Masters Athletics, as printed by Australian Masters Athletics in 2026: one weight for each starting age below.
const MASTERS_FROM = { men: [35, 50, 60, 70, 80], women: [35, 50, 60, 75] }
const MASTERS_WEIGHTS: Record<string, Record<Runner, number[]>> = {
  SP: { men: [7260, 6000, 5000, 4000, 3000], women: [4000, 3000, 3000, 2000] },
  DT: { men: [2000, 1500, 1000, 1000, 1000], women: [1000, 1000, 1000, 750] },
  HT: { men: [7260, 6000, 5000, 4000, 3000], women: [4000, 3000, 3000, 2000] },
  JT: { men: [800, 700, 600, 500, 400], women: [600, 500, 500, 400] },
  WT: { men: [15880, 11340, 9080, 7260, 5450], women: [9080, 7260, 5450, 4000] },
}
// Every event thrown with a weight. Those without a table above can still be given one by the organizer.
const IN_KG = new Set(['SP', 'SPS', 'DT', 'DTS', 'HT', 'WT', 'MBT', 'UFSP', 'OBSP', 'StSP', 'StDT'])
const IN_GRAMS = new Set(['JT', 'JTS', 'BT', 'CT', 'CTS', 'StJT'])

const band = (max: number | null): Band =>
  max === null || max > 19 ? 'Senior' : max > 17 ? 'U20' : max > 15 ? 'U18' : max > 13 ? 'U16' : max > 11 ? 'U14' : 'U12'

/** The usual height in centimetres, or null when there is none: mixed races, no age group. */
export function standardHurdle(code: string, sex: EventSex, ages: AgeRange | null): number | null {
  if (!isHurdles(code) || sex === 'mixed' || !ages) return null
  const from = ages.min_age
  if (from !== null && from >= 35) return MASTERS[sex][LONG.has(code) ? 'long' : 'short'].find(([age]) => from >= age)![1]
  return (LONG.has(code) ? LONG_HURDLES : SPRINT)[sex][band(ages.max_age)]
}

/** The usual throwing weight in grams, or null when there is none. */
export function standardWeight(code: string, sex: EventSex, ages: AgeRange | null): number | null {
  if (sex === 'mixed' || !ages) return null
  const from = ages.min_age
  if (from !== null && from >= 35) return MASTERS_WEIGHTS[code]?.[sex][MASTERS_FROM[sex].findLastIndex((age) => from >= age)] ?? null
  return WEIGHTS[code]?.[sex][BANDS.indexOf(band(ages.max_age))] ?? null
}

export const isHurdles = (code: string) => SHORT.has(code) || LONG.has(code)

/** What an event has a size of, and the unit it is typed in. Null for events with neither hurdles nor a throwing weight. */
export function sizeOf(code: string): { label: 'Hurdles' | 'Weight'; unit: 'cm' | 'kg' | 'g' } | null {
  if (isHurdles(code)) return { label: 'Hurdles', unit: 'cm' }
  return IN_KG.has(code) ? { label: 'Weight', unit: 'kg' } : IN_GRAMS.has(code) ? { label: 'Weight', unit: 'g' } : null
}

export const standardSize = (code: string, sex: EventSex, ages: AgeRange | null) => standardHurdle(code, sex, ages) ?? standardWeight(code, sex, ages)

/** The number as people type it: "84.0", "7.26" (kg), "600" (g). */
export const sizeNumber = (code: string, size: number) => {
  const unit = sizeOf(code)?.unit
  return unit === 'cm' ? size.toFixed(1) : String(unit === 'kg' ? size / 1000 : size)
}
/** "84.0 cm", "7.26 kg", "600 g". */
export const sizeText = (code: string, size: number) => `${sizeNumber(code, size)} ${sizeOf(code)?.unit}`

/** Hurdle heights are typed in centimetres. Empty means the standard height (null); undefined is not a height. */
export function parseHurdle(raw: string): number | null | undefined {
  if (raw === '') return null
  if (!/^\d{2,3}([.,]\d)?$/.test(raw)) return undefined
  const cm = Number(raw.replace(',', '.'))
  return cm >= HURDLE_MIN && cm <= HURDLE_MAX ? cm : undefined
}

/** Weights are typed in the event's unit and kept in grams. Empty means the standard weight (null); undefined is not a weight. */
export function parseWeight(code: string, raw: string): number | null | undefined {
  if (raw === '') return null
  const kg = IN_KG.has(code)
  if (!(kg ? /^\d{1,2}([.,]\d{1,3})?$/ : /^\d{3,4}$/).test(raw)) return undefined
  const grams = kg ? Math.round(Number(raw.replace(',', '.')) * 1000) : Number(raw)
  return grams >= WEIGHT_MIN && grams <= WEIGHT_MAX ? grams : undefined
}

// The official ones, which differ for men and women. The database has the same lists, with the points: private.combined_parts.
const PENTATHLON = [[{ name: '60m hurdles', code: '60mH' }, { name: 'high jump' }, { name: 'shot put', code: 'SP' }, { name: 'long jump' }, { name: '800m' }]]
const MENS_PENTATHLON = [[{ name: '60m hurdles', code: '60mH' }, { name: 'long jump' }, { name: 'shot put', code: 'SP' }, { name: 'high jump' }, { name: '1000m' }]]

// The client's own lists (2026-12-25). The decathlon and heptathlon are the World Athletics order (Rule 39).
const COMBINED: Record<string, { name: string; code?: string }[][]> = {
  Dec: [
    [{ name: '100m' }, { name: 'long jump' }, { name: 'shot put', code: 'SP' }, { name: 'high jump' }, { name: '400m' }],
    [{ name: '110m hurdles', code: '110mH' }, { name: 'discus throw', code: 'DT' }, { name: 'pole vault' }, { name: 'javelin throw', code: 'JT' }, { name: '1500m' }],
  ],
  Hep: [
    [{ name: '100m hurdles', code: '100mH' }, { name: 'high jump' }, { name: 'shot put', code: 'SP' }, { name: '200m' }],
    [{ name: 'long jump' }, { name: 'javelin throw', code: 'JT' }, { name: '800m' }],
  ],
  Hepsh: [
    [{ name: '60m' }, { name: 'long jump' }, { name: 'shot put', code: 'SP' }, { name: 'high jump' }],
    [{ name: '60m hurdles', code: '60mH' }, { name: 'pole vault' }, { name: '1000m' }],
  ],
  Pen: PENTATHLON,
  Pensh: PENTATHLON,
}

/** The events of a decathlon, heptathlon or pentathlon, day by day, with this age group's hurdle height and weights. Null for any other event. */
export function combinedDays(code: string, sex: EventSex, ages: AgeRange | null): string[][] | null {
  return (
    (sex === 'men' && COMBINED[code] === PENTATHLON ? MENS_PENTATHLON : COMBINED[code])?.map((day) =>
      day.map((e) => {
        const size = e.code ? standardSize(e.code, sex, ages) : null
        return size === null ? e.name : `${e.name} (${sizeText(e.code!, size)})`
      }),
    ) ?? null
  )
}
