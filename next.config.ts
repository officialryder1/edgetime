import { execSync } from 'node:child_process'
import type { NextConfig } from 'next'

// One id per deploy (the commit). A page left open across a deploy then reloads itself instead of
// calling server actions the new build no longer has, which showed as a 404 until a manual reload.
function commitId(): string | undefined {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || undefined
  } catch {
    return undefined
  }
}

const nextConfig: NextConfig = {
  // Runs as a Node.js server on Hostinger (`next start`). No static export:
  // the ingest API, server-side auth and SSR results pages need a server.
  poweredByHeader: false,
  deploymentId: process.env.NEXT_DEPLOYMENT_ID || commitId(),
  // Lets the dev server answer on admin.localhost, the local stand-in for admin.edgetime.ng.
  allowedDevOrigins: ['admin.localhost', 'site.localhost'],
  // Competition banners live in the public Supabase Storage bucket; the image optimizer resizes them.
  images: {
    remotePatterns: process.env.NEXT_PUBLIC_SUPABASE_URL
      ? [new URL(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/competition-banners/**`)]
      : [],
  },
  // Uploads go through a server action: up to 5 MB of information PDF plus the rest of the form.
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  // Registration moved into Details and Requests into Entries (TODO.md 126).
  async redirects() {
    return [
      { source: '/competitions/:id/registration', destination: '/competitions/:id/details#registration', permanent: false },
      { source: '/competitions/:id/requests', destination: '/competitions/:id/entries?view=requests', permanent: false },
    ]
  },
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
