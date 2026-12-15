// Landing point for links in Supabase emails (confirm sign-up, reset password).
// Supports both link styles: PKCE `?code=` (default templates) and `?token_hash=&type=`
// (works when the link is opened on a different device from the one that asked for it).
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { safeNextPath } from '@/lib/auth/validation'
import { hasOrganizerRole } from '@/lib/auth/session'
import { landingPath } from '@/lib/site-origin'
import { createClient } from '@/lib/supabase/server'

const OTP_TYPES: readonly EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const next = safeNextPath(params.get('next'))
  const code = params.get('code')
  const tokenHash = params.get('token_hash')
  const type = params.get('type')

  const supabase = await createClient()
  let ok = false

  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error
  } else if (tokenHash && type && (OTP_TYPES as readonly string[]).includes(type)) {
    ok = !(await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash })).error
  }

  if (!ok) redirect('/sign-in?notice=link-expired')
  if (type === 'recovery') redirect('/reset-password')
  if (next) redirect(next)
  const { data } = await supabase.auth.getUser()
  redirect(await landingPath(data.user ? await hasOrganizerRole(supabase, data.user.id) : false))
}
