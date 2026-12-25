import { describe, expect, it } from 'vitest'
import { combinedDays, parseHurdle, standardHurdle } from '@/lib/hurdles'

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

  it('are left out where there is no usual height', () => {
    expect(standardHurdle('100mH', 'mixed', senior)).toBeNull()
    expect(standardHurdle('100mH', 'women', null)).toBeNull()
    expect(standardHurdle('100mH', 'men', senior)).toBeNull()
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

describe('combined events', () => {
  it('list ten and seven events, with the age group’s hurdles', () => {
    expect(combinedDays('Dec', 'men', under(17))!.flat()).toHaveLength(10)
    expect(combinedDays('Dec', 'men', under(17))![1]![0]).toBe('110m hurdles (91.4 cm)')
    expect(combinedDays('Hep', 'women', senior)!.flat()).toHaveLength(7)
    expect(combinedDays('Hep', 'women', senior)![0]![0]).toBe('100m hurdles (84.0 cm)')
    expect(combinedDays('100m', 'men', senior)).toBeNull()
  })
})
