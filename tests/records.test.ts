import { describe, expect, it } from 'vitest'
import { recordFlag, recordLabel, roundRecordFlags } from '@/lib/records'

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

describe('round record flags', () => {
  it('flags only the best performance of the round', () => {
    const flags = roundRecordFlags(
      [
        { entryId: 'a', mark: 10390, wind: 1.1 },
        { entryId: 'b', mark: 10410, wind: 1.1 },
        { entryId: 'c', mark: 10470, wind: 1.1 },
      ],
      'time',
      [{ kind: 'MR', mark: 10450 }],
    )
    expect([...flags]).toEqual([['a', 'MR']])
  })

  it('skips a wind-aided winner and looks at the best legal mark', () => {
    const flags = roundRecordFlags(
      [
        { entryId: 'a', mark: 650, wind: 2.5 },
        { entryId: 'b', mark: 645, wind: 1.0 },
      ],
      'distance',
      [{ kind: 'MR', mark: 640 }],
    )
    expect([...flags]).toEqual([['b', 'MR']])
  })
})
