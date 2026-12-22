import { afterEach, describe, expect, it, vi } from 'vitest'
import { assetsIn, savePage } from '@/lib/offline'

describe('assetsIn', () => {
  it('finds what a saved page needs, once each, and nothing from other sites', () => {
    const html = `<link rel="stylesheet" href="/_next/static/css/a1.css?dpl=c4b86bd&amp;x=1"/><script src="/_next/static/chunks/app/(public)/results/%5Bid%5D/page-9.js?dpl=c4b86bd"></script>
      <img src="/flags/ng.svg"/><img src="/flags/ng.svg"/><img src="https://example.com/x.png"/><a href="/results">All</a>
      <script>self.__next_f.push([1,"HL[\\"/_next/static/media/f.p.woff2\\",\\"font\\"]"])</script>`
    expect(assetsIn(html)).toEqual([
      '/_next/static/css/a1.css?dpl=c4b86bd',
      '/_next/static/chunks/app/(public)/results/%5Bid%5D/page-9.js?dpl=c4b86bd',
      '/flags/ng.svg',
      '/_next/static/media/f.p.woff2',
    ])
    expect(assetsIn('')).toEqual([])
  })
})

describe('savePage', () => {
  afterEach(() => vi.unstubAllGlobals())
  /** Stands in for the browser's cache: one map for each name. */
  function device(answer: () => Response) {
    const stores: Record<string, Map<string, unknown>> = { 'edgetime-pages': new Map(), 'edgetime-assets': new Map() }
    const request = vi.fn(async () => answer())
    vi.stubGlobal('fetch', request)
    vi.stubGlobal('caches', {
      open: async (name: string) => ({
        keys: async () => [...stores[name]!.keys()],
        match: async (k: string) => stores[name]!.get(k),
        put: async (k: string, v: unknown) => void stores[name]!.set(k, v),
        add: async (k: string) => void stores[name]!.set(k, true),
        delete: async (k: string) => stores[name]!.delete(k),
      }),
    })
    return { pages: stores['edgetime-pages']!, assets: stores['edgetime-assets']!, request }
  }

  it('asks as a signed-out visitor and keeps the page with its files', async () => {
    const d = device(() => new Response('<img src="/flags/ng.svg"/>'))
    await savePage('/results/a', ['/_next/static/media/f.woff2'])
    expect(d.request).toHaveBeenCalledWith('/results/a', { credentials: 'omit', cache: 'no-store' })
    expect([...d.pages.keys()]).toEqual(['/results/a'])
    expect([...d.assets.keys()]).toEqual(['/flags/ng.svg', '/_next/static/media/f.woff2'])
  })
  it('never keeps a draft, and drops a page that is no longer public', async () => {
    const d = device(() => new Response('Not found', { status: 404 }))
    await savePage('/results/draft', [])
    expect(d.pages.size).toBe(0)
    d.pages.set('/results/withdrawn', new Response(''))
    await savePage('/results/withdrawn', [])
    expect(d.pages.size).toBe(0)
  })
  it('keeps the old copy when the server fails', async () => {
    const d = device(() => new Response('', { status: 500 }))
    d.pages.set('/results/a', 'old')
    await savePage('/results/a', [])
    expect(d.pages.get('/results/a')).toBe('old')
  })
  it('keeps the 40 newest pages', async () => {
    const d = device(() => new Response('x'))
    for (let n = 0; n < 42; n++) await savePage(`/results/${n}`, [])
    expect(d.pages.size).toBe(40)
    expect(d.pages.has('/results/1')).toBe(false)
    expect(d.pages.has('/results/41')).toBe(true)
  })
})
