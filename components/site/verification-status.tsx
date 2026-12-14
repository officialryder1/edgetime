import { BadgeCheck, Clock } from 'lucide-react'
import { formatDate } from '@/lib/format'

/** Whether an EdgeTime admin has checked this organization. Icon plus words, never colour alone. */
export function VerificationStatus({ verifiedAt }: { verifiedAt: string | null }) {
  if (verifiedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-sprint-deep">
        <BadgeCheck aria-hidden="true" className="size-[18px]" />
        Verified {formatDate(verifiedAt)}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
      <Clock aria-hidden="true" className="size-[18px]" />
      Awaiting verification
    </span>
  )
}
