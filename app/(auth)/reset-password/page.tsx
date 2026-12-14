import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { FormMessage } from '@/components/ui/field'
import { createClient } from '@/lib/supabase/server'
import { ResetPasswordForm } from './reset-password-form'

export const metadata: Metadata = { title: 'Choose a new password — EdgeTime' }

export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()

  return (
    <>
      <AuthHeading title="Choose a new password" />
      {data.user ? (
        <ResetPasswordForm />
      ) : (
        <FormMessage tone="error">
          Open the reset link from your email to get here, or{' '}
          <Link href="/forgot-password" className="font-semibold underline underline-offset-4">
            request a new link
          </Link>
          .
        </FormMessage>
      )}
    </>
  )
}
