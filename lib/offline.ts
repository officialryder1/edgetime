// Offline reading: keeps public meet pages someone has opened on their device. public/sw.js shows them when there is
// no connection. The cache names, and the header with the time saved, are repeated there.

const PAGES = 'edgetime-pages'
const ASSETS = 'edgetime-assets'
const MAX_PAGES = 40
const MAX_ASSETS = 400

/** The styles, scripts and flags a page names in its HTML, as addresses on this site. */
export function assetsIn(html: string): string[] {
  const found = html.replaceAll('&amp;', '&').match(/\/(?:_next\/static|flags|brand)\/[^"'\\\s,<>]+\.[a-z0-9]+(?:\?dpl=[\w-]+)?/g)
  return [...new Set(found)]
}

/**
 * Saves a public page the way a signed-out visitor sees it (no cookies are sent), so nothing personal stays on a
 * shared phone and a draft, which only its organizers can open, comes back 404 and is never kept. `loaded` is what
 * the open page has fetched: it adds what the HTML does not name, such as fonts and the banner in this screen's size.
 */
export async function savePage(url: string, loaded: string[]): Promise<void> {
  const response = await fetch(url, { credentials: 'omit', cache: 'no-store' })
  const pages = await caches.open(PAGES)
  // Unpublished or removed since it was saved.
  if (response.status === 404) return void (await pages.delete(url))
  if (!response.ok || response.redirected) return
  const html = await response.text()

  const assets = await caches.open(ASSETS)
  await Promise.allSettled(
    [...new Set([...assetsIn(html), ...loaded])].map(async (a) => (await assets.match(a, { ignoreVary: true })) ?? assets.add(a)),
  )
  await pages.delete(url) // so the newest is last, for trimming
  await pages.put(url, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Saved-At': new Date().toISOString() } }))
  await trim(pages, MAX_PAGES)
  await trim(assets, MAX_ASSETS)
}

/** Drops the oldest. */
async function trim(cache: Cache, max: number) {
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)))
}
