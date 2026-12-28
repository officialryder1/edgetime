import { HOST_SUBJECT, SUPPORT_EMAIL, supportHref } from '@/lib/support'

/** "Contact support" for details that only EdgeTime can change. */
export function SupportLink({ subject = 'Correct my EdgeTime details' }: { subject?: string }) {
  return (
    <a href={supportHref(subject)} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
      Contact support
    </a>
  )
}

/** For whoever wants to host a meet: only EdgeTime creates organizations. The address is written out, for people without a mail app. */
export function HostLink() {
  return (
    <>
      <a href={supportHref(HOST_SUBJECT)} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
        Contact us to host a meet
      </a>{' '}
      ({SUPPORT_EMAIL})
    </>
  )
}
