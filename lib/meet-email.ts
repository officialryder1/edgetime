// Emails to the people registered for a meet: limits shared by the form, the server action and the database checks.
export const MEET_SUBJECT_MAX = 120
export const MEET_BODY_MAX = 4000

export const AUDIENCES = { all: 'Everyone registered', accepted: 'Accepted only' } as const
export type Audience = keyof typeof AUDIENCES
export const isAudience = (value: string): value is Audience => Object.hasOwn(AUDIENCES, value)

export const people = (n: number) => (n === 1 ? '1 person' : `${n} people`)

/** What became of a message, for the list of sent ones. `sent` is null when the app never reported back. */
export function sentText(sent: number | null, recipients: number): string {
  if (sent === null) return `Not confirmed: it was meant for ${people(recipients)}`
  if (sent === 0) return 'Not sent'
  return sent < recipients ? `Sent to ${sent} of ${people(recipients)}` : `Sent to ${people(sent)}`
}
