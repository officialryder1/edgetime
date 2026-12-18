import { describe, expect, it } from 'vitest'
import { recordFlag, recordLabel } from '@/lib/records'

describe('record flags', () => {
  const sprint = [
    { kind: 'MR' as const, mark: 10500 },
    { kind: 'NR' as const, mark: 9850 },
  ]

  it('flags a faster time as a meet record, and the most important record broken', () => {
    expect(recordFlag(10400, 'time', sprint)).toBe('MR')
    expect(recordFlag(9800, 'time', sprint)).toBe('NR')
    expect(recordFlag(10600, 'time', sprint)).toBeNull()
  })

  it('marks an equalled record', () => {
    expect(recordFlag(10500, 'time', sprint)).toBe('=MR')
    expect(recordLabel('=MR')).toBe('Equals the meet record')
  })

  it('wants more for distances and heights', () => {
    expect(recordFlag(650, 'distance', [{ kind: 'MR', mark: 640 }])).toBe('MR')
    expect(recordFlag(630, 'distance', [{ kind: 'MR', mark: 640 }])).toBeNull()
  })

  it('ignores wind-aided marks', () => {
    expect(recordFlag(10400, 'time', sprint, 2.1)).toBeNull()
    expect(recordFlag(10400, 'time', sprint, 2.0)).toBe('MR')
  })
})
