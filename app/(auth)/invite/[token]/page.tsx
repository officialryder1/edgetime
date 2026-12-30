import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthHeading } from '@/components/site/auth-heading'
import { Button } from '@/components/ui/button'
import { getViewer } from '@/lib/auth/session'
import { isCompetitionRole, officialLabel } from '@/lib/competition-roles'
import { formatDate } from '@/lib/format'
import { isInviteTokenShape } from '@/lib/invitations'
import { ROLE_LABELS } from '@/lib/orgs'
import { AcceptForm } from './accept-form'

// The token in the address is the secret: keep it out of search engines and Referer headers.
export const metadata: Metadata = {
  title: 'Invitation — EdgeTime',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

const CLOSED: Record<string, { title: string; text: string }> = {
  accepted: { title: 'Already accepted', text: 'This invitation has already been used. If it was yours, you’ll find the organization on your account.' },
  revoked: { title: 'Invitation cancelled', text: 'The organization cancelled this invitation. Ask them to send you a new link.' },
  expired: { title: 'Invitation expired', text: 'Invitation links work for 14 days. Ask the organization to send you a new one.' },
}

export default async function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params
  const { supabase, user } = await getViewer()

  const { data } = isInviteTokenShape(token)
    ? await supabase.rpc('invitation_preview', { p_token: token })
    : { data: null }
  const invite = data?.[0]

  if (!invite) {
    return (
      <>
        <AuthHeading title="Link not recognised" />
        <p className="text-muted-foreground">
          This invitation link is not valid. Check you opened the whole link, or ask the organization to send a new one.
        </p>
        <HomeLink signedIn={Boolean(user)} />
      </>
    )
  }

  const closed = CLOSED[invite.status]
  if (closed) {
    return (
      <>
        <AuthHeading title={closed.title} />
        <p className="text-muted-foreground">{closed.text}</p>
        <HomeLink signedIn={Boolean(user)} />
      </>
    )
  }

  const back = encodeURIComponent(`/invite/${token}`)
  const role = (isCompetitionRole(invite.role) ? officialLabel(invite.role, invite.event_kinds ?? []) : ROLE_LABELS[invite.role]).toLowerCase()

  return (
    <>
      <AuthHeading title={invite.competition_name ? `Help run ${invite.competition_name}` : `Join ${invite.organization_name}`}>
        {invite.invited_by_name ? `${invite.invited_by_name} invited you` : 'You’re invited'}{' '}
        {invite.competition_name ? `to ${invite.organization_name}’s competition as ${role}.` : `to join as ${role}.`}
      </AuthHeading>

      <dl className="mb-8 grid gap-3 border-y border-border py-4 text-[15px]">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Sent to</dt>
          <dd className="font-semibold text-night">{invite.email_hint}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Works until</dt>
          <dd className="font-display font-semibold tabular-nums text-night">{formatDate(invite.expires_at)}</dd>
        </div>
      </dl>

      {user ? (
        <AcceptForm token={token} signedInAs={user.email ?? 'your account'} />
      ) : (
        <div className="grid gap-4">
          <p className="text-[15px] text-muted-foreground">
            Use the email address this invitation was sent to. New to EdgeTime? Create an account, confirm your email, and
            you’ll come straight back here.
          </p>
          <Button asChild size="lg">
            <Link href={`/sign-up?next=${back}`}>Create an account</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={`/sign-in?next=${back}`}>Sign in</Link>
          </Button>
        </div>
      )}
    </>
  )
}

function HomeLink({ signedIn }: { signedIn: boolean }) {
  return (
    <p className="mt-8">
      <Link href={signedIn ? '/account' : '/'} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
        {signedIn ? 'Go to your account' : 'Go to the EdgeTime home page'}
      </Link>
    </p>
  )
}
