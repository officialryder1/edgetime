import { describe, expect, it, vi } from 'vitest'
import { ROUND_LABEL } from '@/lib/events'
import { heatName } from '@/lib/race-events'

vi.mock('server-only', () => ({}))

describe('heatName', () => {
  it('names one heat of a round', () => {
    const name = (kind: 'heat' | 'quarterfinal' | 'semifinal' | 'final') => heatName({ kind, name: ROUND_LABEL[kind] }, 'Heat', 2)
    expect([name('heat'), name('quarterfinal'), name('semifinal'), name('final')]).toEqual(['Heat 2', 'Quarterfinal 2', 'Semi-final 2', 'Final, heat 2'])
  })
})
