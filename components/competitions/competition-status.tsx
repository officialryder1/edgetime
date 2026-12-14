import { Ban, Globe, PencilLine } from 'lucide-react'
import { type CompetitionStatus, STATUS_LABEL } from '@/lib/competitions'
import { cn } from '@/lib/utils'

const ICON = { draft: PencilLine, published: Globe, cancelled: Ban } as const

/** Draft, Public or Cancelled: icon plus word, never colour alone. */
export function CompetitionStatusLabel({ status, className }: { status: CompetitionStatus; className?: string }) {
  const Icon = ICON[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-semibold',
        status === 'published' ? 'text-sprint-deep' : status === 'cancelled' ? 'text-destructive' : 'text-muted-foreground',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-[18px] shrink-0" />
      {STATUS_LABEL[status]}
    </span>
  )
}
