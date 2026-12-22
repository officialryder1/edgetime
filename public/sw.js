// Offline reading. With a connection every page comes from the server, always; only when that fails is the copy saved
// by lib/offline.ts shown, marked with the time it was saved. Nothing is saved here.
const PAGES = 'edgetime-pages'
const ASSETS = 'edgetime-assets'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  // Preload: the page request does not wait for this worker to start.
  event.waitUntil(Promise.all([self.clients.claim(), self.registration.navigationPreload?.enable()]))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(fromServer(event).catch(() => savedPage(url)))
  } else if (/^\/(_next\/(static|image)|flags|brand)(\/|$)/.test(url.pathname)) {
    event.respondWith(
      fetch(request).catch(async (error) => {
        const saved = await (await caches.open(ASSETS)).match(request, { ignoreVary: true })
        if (saved) return saved
        throw error
      }),
    )
  }
})

async function fromServer(event) {
  return (await event.preloadResponse) ?? fetch(event.request)
}

async function savedPage(url) {
  const pages = await caches.open(PAGES)
  const page = await pages.match(url.pathname + url.search)
  if (!page) return offlinePage(pages)
  const at = new Date(page.headers.get('X-Saved-At'))
  const html = await page.text()
  // At the end of the body, where React leaves it alone; removed by OfflineReading once fresh content arrives.
  const end = html.lastIndexOf('</body>')
  return new Response(html.slice(0, end) + notice(at) + html.slice(end), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

const when = (date) =>
  date.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const notice = (at) => `<div id="offline-copy" role="status">
<style>body{padding-top:3.25rem}#offline-copy>p{position:fixed;inset:0 0 auto;z-index:50;min-height:3.25rem;margin:0;padding:.25rem 1rem;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#f4b41a;color:#0c1e30;font-size:16px;line-height:1.25;font-weight:600;text-align:center}@media print{body{padding-top:0}#offline-copy>p{position:static}}</style>
<p>No connection. Saved ${when(at)}.</p>
<script>addEventListener('online',function(){if(document.getElementById('offline-copy'))location.reload()})</script>
</div>`

/** For a page that was never saved: says so, and lists the ones that were, newest first. */
async function offlinePage(pages) {
  const byTitle = new Map()
  for (const key of (await pages.keys()).reverse()) {
    const html = await (await pages.match(key)).text()
    // Straight from our own page, so already escaped.
    const title = (/<title>([^<]*)/.exec(html)?.[1] ?? 'Saved page').replace(/ — EdgeTime$/, '')
    const { pathname, search } = new URL(key.url)
    if (!byTitle.has(title)) byTitle.set(title, (pathname + search).replaceAll('&', '&amp;'))
  }
  const links = [...byTitle].map(([title, href]) => `<li><a href="${href}">${title}</a></li>`).join('')
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No connection — EdgeTime</title>
<style>body{margin:0;background:#f6f8fa;color:#0c1e30;font:17px/1.5 system-ui,sans-serif}main{max-width:34rem;margin:auto;padding:4rem 1.25rem}h1{font-size:2rem;line-height:1.1;margin:0 0 .75rem}h2{font-size:1.15rem;margin:2.5rem 0 .5rem}ul{list-style:none;margin:0;padding:0;border-top:1px solid #d5dee7}li{border-bottom:1px solid #d5dee7}a{display:block;padding:.75rem 0;color:#0068b8;font-weight:600;overflow-wrap:anywhere}button{min-height:44px;padding:0 1.25rem;border:0;border-radius:.5rem;background:#0068b8;color:#fff;font:inherit;font-weight:600}a:focus-visible,button:focus-visible{outline:3px solid #009bff;outline-offset:3px}</style></head>
<body><main><h1>You’re offline</h1><p>This page needs a connection. It will open by itself when you are back online.</p><button onclick="location.reload()">Try again</button>
${links ? `<h2>Saved on this device</h2><ul>${links}</ul>` : '<p>Public meet pages you open are saved here for next time.</p>'}
</main><script>addEventListener('online',function(){location.reload()})</script></body></html>`
  return new Response(body, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
