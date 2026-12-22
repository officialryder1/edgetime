import type { MetadataRoute } from 'next'

// Makes EdgeTime installable. Reading public meet pages offline: public/sw.js.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'EdgeTime',
    short_name: 'EdgeTime',
    description: 'Athletics meets: entries, start lists and live results.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0c1e30',
    theme_color: '#0c1e30',
    icons: [
      { src: '/brand/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
