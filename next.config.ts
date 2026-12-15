import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Runs as a Node.js server on Hostinger (`next start`). No static export:
  // the ingest API, server-side auth and SSR results pages need a server.
  poweredByHeader: false,
  // Lets the dev server answer on admin.localhost, the local stand-in for admin.edgetime.ng.
  allowedDevOrigins: ['admin.localhost', 'site.localhost'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
