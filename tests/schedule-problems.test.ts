import { describe, expect, it } from 'vitest'
import { scheduleProblems, type TimedRound } from '@/lib/events'

const meet = { starts_at: '2026-12-17T08:00:00Z', ends_at: '2026-12-17T17:00:00Z' }
const round = (id: string, kind: TimedRound['kind'], startsAt: string | null, eventId = 'e1'): TimedRound => ({ id, eventId, kind, startsAt })

describe('scheduleProblems', () => {
  it('passes a timetable that runs in order inside the dates', () => {
    const rounds = [round('h', 'heat', '2026-12-17T08:00:00Z'), round('s', 'semifinal', '2026-12-17T12:00:00Z'), round('f', 'final', '2026-12-17T17:00:00Z')]
    expect(scheduleProblems(rounds, meet).size).toBe(0)
  })

  it('flags a round outside the dates, and one timed before the round that feeds it', () => {
    const rounds = [
      round('q', 'quarterfinal', '2026-12-17T14:51:00Z'),
      round('s', 'semifinal', '2026-12-17T13:02:00Z'),
      round('f', 'final', '2026-12-18T14:59:00Z'),
      round('x', 'heat', null),
    ]
    const p = scheduleProblems(rounds, meet)
    expect(p.get('s')).toEqual(['Starts no later than the quarterfinals, which must run first.'])
    expect(p.get('f')).toEqual(['Outside the competition’s dates and times.'])
    expect(p.has('q')).toBe(false)
    expect(p.has('x')).toBe(false)
  })

  it('lets extra finals run before the final, and keeps events apart', () => {
    const rounds = [
      round('s', 'semifinal', '2026-12-17T10:00:00Z'),
      round('b', 'final_b', '2026-12-17T15:00:00Z'),
      round('f', 'final', '2026-12-17T14:00:00Z'),
      round('h2', 'heat', '2026-12-17T16:00:00Z', 'e2'),
    ]
    expect(scheduleProblems(rounds, meet).size).toBe(0)
  })
})
