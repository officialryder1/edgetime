import { describe, expect, it } from 'vitest'
import { bornIn } from '@/lib/events'

describe('bornIn', () => {
  it('turns ages on 31 December into birth years', () => {
    expect(bornIn(null, 19, 2027)).toBe('Born 2008 or later') // U20: 19 on 31 Dec 2027
    expect(bornIn(35, null, 2027)).toBe('Born 1992 or earlier')
    expect(bornIn(16, 17, 2027)).toBe('Born 2010 to 2011')
    expect(bornIn(null, null, 2027)).toBe('Any age')
  })
})
