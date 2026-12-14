'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { AuthError } from '@supabase/supabase-js'
import type { FormState } from '@/lib/auth/form-state'
import {
  safeNextPath,
  text,
  validateEmail,
  validateFullName,
  validateNewPassword,
} from '@/lib/auth/validation'
import { createClient } from '@/lib/supabase/server'

async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  const h = await headers()
  const origin = h.get('origin')
  if (origin) return origin
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

function friendly(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match. Check them and try again.'
    case 'email_not_confirmed':
      return 'Confirm your email address first. Open the link we sent you, then sign in.'
    case 'weak_password':
      return 'Choose a stronger password: longer, and not one you use elsewhere.'
    case 'same_password':
      return 'Your new password must be different from the current one.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a few minutes and try again.'
    case 'signup_disabled':
      return 'New accounts are not open yet.'
    default:
      return 'Something went wrong on our side. Try again in a moment.'
  }
}

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const fullName = text(form, 'full_name')
  const email = text(form, 'email').toLowerCase()
  const password = typeof form.get('password') === 'string' ? (form.get('password') as string) : ''
  const next = safeNextPath(form.get('next'))
  const values = { full_name: fullName, email }

  const fieldErrors = {
    full_name: validateFullName(fullName),
    email: validateEmail(email),
    password: validateNewPassword(password),
  }
  if (Object.values(fieldErrors).some(Boolean)) return { status: 'error', fieldErrors, values }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  })
  if (error) return { status: 'error', message: friendly(error), values }

  // Email confirmation off (e.g. local testing): already signed in.
  if (data.session) redirect(next)

  // Same answer whether or not the address already had an account, so the form can't be used to
  // find out who is registered.
  return { status: 'success', values: { email } }
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, 'email').toLowerCase()
  const password = typeof form.get('password') === 'string' ? (form.get('password') as string) : ''
  const next = safeNextPath(form.get('next'))
  const values = { email }

  const emailError = validateEmail(email)
  if (emailError || !password) {
    return {
      status: 'error',
      fieldErrors: { email: emailError, password: password ? undefined : 'Enter your password.' },
      values,
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { status: 'error', message: friendly(error), values }

  redirect(next)
}

export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, 'email').toLowerCase()
  const emailError = validateEmail(email)
  if (emailError) return { status: 'error', fieldErrors: { email: emailError }, values: { email } }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
  })
  if (error && (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit')) {
    return { status: 'error', message: friendly(error), values: { email } }
  }
  // Always the same answer, registered or not.
  return { status: 'success', values: { email } }
}

export async function updatePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = typeof form.get('password') === 'string' ? (form.get('password') as string) : ''
  const passwordError = validateNewPassword(password)
  if (passwordError) return { status: 'error', fieldErrors: { password: passwordError } }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) {
    return { status: 'error', message: 'Your reset link has expired. Request a new one.' }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { status: 'error', message: friendly(error) }

  redirect('/account?notice=password-updated')
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}
