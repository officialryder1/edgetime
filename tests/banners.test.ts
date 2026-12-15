import { describe, expect, it } from 'vitest'
import { BANNER_MAX_BYTES, checkBanner } from '@/lib/banners'

const bytes = (...head: number[]) => new Uint8Array([...head, 0, 0, 0, 0, 0, 0, 0, 0])
const text = (s: string) => [...s].map((c) => c.charCodeAt(0))

describe('banner files', () => {
  it('knows images by their first bytes', () => {
    expect(checkBanner(bytes(0xff, 0xd8, 0xff, 0xe0))).toMatchObject({ ok: true, ext: 'jpg', type: 'image/jpeg' })
    expect(checkBanner(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toMatchObject({ ok: true, ext: 'png' })
    expect(checkBanner(bytes(...text('RIFF'), 1, 2, 3, 4, ...text('WEBP')))).toMatchObject({ ok: true, ext: 'webp' })
  })

  it('refuses anything else, empty files and big files', () => {
    expect(checkBanner(bytes(...text('<svg ')))).toEqual({ ok: false, error: 'type' })
    expect(checkBanner(new Uint8Array())).toEqual({ ok: false, error: 'empty' })
    const big = new Uint8Array(BANNER_MAX_BYTES + 1)
    big.set([0xff, 0xd8, 0xff])
    expect(checkBanner(big)).toEqual({ ok: false, error: 'size' })
  })
})
