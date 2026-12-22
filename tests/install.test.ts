import { describe, expect, it } from 'vitest'
import { QUIET_DAYS, isAppleTouch, isQuiet } from '@/lib/install'

describe('install notice', () => {
  const now = Date.UTC(2026, 11, 22)
  const daysAgo = (n: number) => String(now - n * 86_400_000)
  it('stays away for a while after "Not now", then may return', () => {
    expect(isQuiet(null, now)).toBe(false)
    expect(isQuiet(daysAgo(1), now)).toBe(true)
    expect(isQuiet(daysAgo(QUIET_DAYS), now)).toBe(false)
    expect(isQuiet('nonsense', now)).toBe(false)
  })
  it('knows iPhones and iPads from Macs', () => {
    expect(isAppleTouch('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
    expect(isAppleTouch('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isAppleTouch('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(isAppleTouch('Mozilla/5.0 (Linux; Android 14)', 5)).toBe(false)
  })
})
