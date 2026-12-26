import { describe, expect, it } from 'vitest'
import { combinedDays, parseHurdle, parseWeight, sizeText, standardHurdle, standardSize, standardWeight } from '@/lib/hurdles'

const under = (max: number) => ({ min_age: null, max_age: max })
const senior = { min_age: null, max_age: null }

describe('hurdle heights', () => {
  it('differ by gender and age group', () => {
    expect(standardHurdle('100mH', 'women', senior)).toBe(84)
    expect(standardHurdle('100mH', 'women', under(17))).toBe(76.2)
    expect(standardHurdle('110mH', 'men', senior)).toBe(106.7)
    expect(standardHurdle('110mH', 'men', under(19))).toBe(99.1)
    expect(standardHurdle('110mH', 'men', under(17))).toBe(91.4)
    expect(standardHurdle('100mH', 'men', under(15))).toBe(84)
    expect(standardHurdle('60mH', 'men', under(19))).toBe(99.1)
    expect(standardHurdle('400mH', 'men', under(17))).toBe(84)
    expect(standardHurdle('400mH', 'women', senior)).toBe(76.2)
  })

  it('follow the masters table from 35', () => {
    expect(standardHurdle('110mH', 'men', { min_age: 35, max_age: null })).toBe(99.1)
    expect(standardHurdle('80mH', 'women', { min_age: 60, max_age: 69 })).toBe(68.6)
    expect(standardHurdle('400mH', 'men', { min_age: 50, max_age: 59 })).toBe(84)
  })

  it('use the age group’s own height at a distance it does not normally run', () => {
    expect(standardHurdle('110mH', 'men', under(15))).toBe(84)
    expect(standardHurdle('110mH', 'men', under(13))).toBe(76.2)
    expect(standardHurdle('400mH', 'men', under(15))).toBe(76.2)
    expect(standardHurdle('80mH', 'women', senior)).toBe(84)
  })

  it('are left out where there is no usual height', () => {
    expect(standardHurdle('100mH', 'mixed', senior)).toBeNull()
    expect(standardHurdle('100mH', 'women', null)).toBeNull()
    expect(standardHurdle('100m', 'women', senior)).toBeNull()
  })

  it('are typed in centimetres', () => {
    expect(parseHurdle('')).toBeNull()
    expect(parseHurdle('76.2')).toBe(76.2)
    expect(parseHurdle('76,2')).toBe(76.2)
    expect(parseHurdle('0.84')).toBeUndefined()
    expect(parseHurdle('120')).toBeUndefined()
  })
})

describe('throwing weights', () => {
  const text = (code: string, sex: 'men' | 'women', ages: Parameters<typeof standardSize>[2]) => sizeText(code, standardSize(code, sex, ages)!)
  it('differ by gender and age group', () => {
    expect(['SP', 'DT', 'HT', 'JT'].map((c) => text(c, 'men', senior))).toEqual(['7.26 kg', '2 kg', '7.26 kg', '800 g'])
    expect(['SP', 'DT', 'HT', 'JT'].map((c) => text(c, 'women', senior))).toEqual(['4 kg', '1 kg', '4 kg', '600 g'])
    expect(['SP', 'DT', 'HT', 'JT'].map((c) => text(c, 'men', under(15)))).toEqual(['4 kg', '1.25 kg', '4 kg', '600 g'])
    expect(['SP', 'DT', 'HT', 'JT'].map((c) => text(c, 'women', under(13)))).toEqual(['2.72 kg', '0.75 kg', '2 kg', '400 g'])
    expect(text('SP', 'men', under(17))).toBe('5 kg')
    expect(text('SP', 'men', under(11))).toBe('2 kg')
  })
  it('follow the masters table from 35', () => {
    expect(standardWeight('SP', 'men', { min_age: 35, max_age: 39 })).toBe(7260)
    expect(standardWeight('DT', 'men', { min_age: 50, max_age: 54 })).toBe(1500)
    expect(standardWeight('JT', 'men', { min_age: 85, max_age: null })).toBe(400)
    expect(standardWeight('HT', 'women', { min_age: 70, max_age: 74 })).toBe(3000)
    expect(standardWeight('WT', 'women', { min_age: 75, max_age: null })).toBe(4000)
  })
  it('are left out where there is no usual weight', () => {
    expect(standardWeight('SP', 'mixed', senior)).toBeNull()
    expect(standardWeight('SP', 'men', null)).toBeNull()
    expect(standardWeight('WT', 'men', senior)).toBeNull()
    expect(standardWeight('LJ', 'men', senior)).toBeNull()
  })
  it('are typed in kilograms, javelins in grams', () => {
    expect(parseWeight('SP', '')).toBeNull()
    expect(parseWeight('SP', '7.26')).toBe(7260)
    expect(parseWeight('DT', '0,75')).toBe(750)
    expect(parseWeight('SP', '600')).toBeUndefined()
    expect(parseWeight('JT', '600')).toBe(600)
    expect(parseWeight('JT', '0.6')).toBeUndefined()
    expect(parseWeight('SP', '40')).toBeUndefined()
  })
})

describe('combined events', () => {
  it('list ten and seven events, with the age group’s hurdles and weights', () => {
    expect(combinedDays('Dec', 'men', under(17))!.flat()).toHaveLength(10)
    expect(combinedDays('Dec', 'men', under(17))![1]![0]).toBe('110m hurdles (91.4 cm)')
    expect(combinedDays('Dec', 'men', under(17))![0]![2]).toBe('shot put (5 kg)')
    expect(combinedDays('Hep', 'women', senior)!.flat()).toHaveLength(7)
    expect(combinedDays('Hep', 'women', senior)![1]![1]).toBe('javelin throw (600 g)')
    expect(combinedDays('Hep', 'women', senior)![0]![0]).toBe('100m hurdles (84.0 cm)')
    expect(combinedDays('Pen', 'women', senior)).toEqual([['60m hurdles (84.0 cm)', 'high jump', 'shot put (4 kg)', 'long jump', '800m']])
    expect(combinedDays('Pensh', 'women', senior)).toEqual(combinedDays('Pen', 'women', senior))
    expect(combinedDays('Pen', 'men', senior)).toEqual([['60m hurdles (106.7 cm)', 'long jump', 'shot put (7.26 kg)', 'high jump', '1000m']])
    expect(combinedDays('100m', 'men', senior)).toBeNull()
  })
})
