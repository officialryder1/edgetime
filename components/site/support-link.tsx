import { supportHref } from '@/lib/support'

/** "Contact support" for details that only EdgeTime can change. */
export function SupportLink({ subject = 'Correct my EdgeTime details' }: { subject?: string }) {
  return (
    <a href={supportHref(subject)} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
      Contact support
    </a>
  )
}
