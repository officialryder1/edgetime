import 'server-only'
import { createHash, randomBytes } from 'node:crypto'

/** The database allows 50 invitations by one person and 10 to one address in 24 hours (private.limit_invitations). */
export const TOO_MANY_INVITES =
  'Not sent: too many invitations in the last 24 hours, from you or to this address. Earlier links still work. Try again tomorrow.'

export const INVITE_DAYS = 14

/**
 * A new invitation secret. The token goes in the link and is shown to the inviter once; only its
 * SHA-256 hash is stored, and the database hashes the same way when the link is opened.
 */
export function newInviteToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashInviteToken(token) }
}

export function hashInviteToken(token: string) {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Tokens are 43 base64url characters; anything else is rejected before touching the database. */
export function isInviteTokenShape(value: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(value)
}

/** Plain-language reasons for accept_invitation() errors (the database raises these keys). */
export const ACCEPT_ERRORS: Record<string, string> = {
  not_found: 'This invitation link is not valid. Check you copied the whole link, or ask for a new one.',
  accepted: 'This invitation has already been used.',
  revoked: 'This invitation was cancelled. Ask the organization for a new one.',
  expired: 'This invitation has expired. Ask the organization for a new one.',
  email_unconfirmed: 'Confirm your email address first, using the link we sent you, then open this invitation again.',
  wrong_email: 'This invitation was sent to a different email address. Sign in with that address to accept it.',
  not_signed_in: 'Sign in to accept this invitation.',
}
