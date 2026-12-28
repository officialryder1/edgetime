import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { shareFor } from '@/lib/share'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('shares one load between visitors, also while it is still running', async () => {
  const load = vi.fn(async (id: string) => ({ id }))
  const shared = shareFor(15, load)
  expect(await Promise.all([shared('a'), shared('a'), shared('b')])).toEqual([{ id: 'a' }, { id: 'a' }, { id: 'b' }])
  vi.advanceTimersByTime(14_000)
  await shared('a')
  expect(load).toHaveBeenCalledTimes(2)
})

it('never gives the first visitor after a quiet spell the old copy', async () => {
  let time = '10:00'
  const shared = shareFor(15, async () => time)
  await shared()
  time = '11:30'
  vi.advanceTimersByTime(15_000)
  expect(await shared()).toBe('11:30')
})

it('does not keep a failed load', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('no answer')).mockResolvedValue('ok')
  const shared = shareFor(15, load)
  await expect(shared()).rejects.toThrow('no answer')
  expect(await shared()).toBe('ok')
})

it('gives everyone their own copy', async () => {
  const shared = shareFor(15, async () => [1, 2])
  ;(await shared()).reverse()
  expect(await shared()).toEqual([1, 2])
})
