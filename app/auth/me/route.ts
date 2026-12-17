// Tells a cached page (the homepage) whether the visitor is signed in, so its header can offer Dashboard instead
// of Sign in. Answers only with where the dashboard is; nothing about the account itself.
import { dashboardHref } from '@/lib/dashboard'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const dashboard = await dashboardHref(await createClient())
  return Response.json({ dashboard }, { headers: { 'Cache-Control': 'private, no-store' } })
}
