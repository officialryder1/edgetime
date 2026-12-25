import { combinedDays, type EventFactsOf, sizeOf, sizeText, standardSize } from '@/lib/hurdles'
import { cn } from '@/lib/utils'

/**
 * Under an event's name: how high its hurdles are, how heavy its shot, discus, hammer or javelin is, or the events a
 * decathlon, heptathlon or pentathlon is made of. Nothing for the rest. `missing` also says when a height or weight is not known.
 */
export function EventFacts({ code, sex, ages, size: own, missing, className }: EventFactsOf & { missing?: boolean; className?: string }) {
  const kind = sizeOf(code)
  const size = own ?? standardSize(code, sex, ages)
  const days = combinedDays(code, sex, ages)
  const unknown = missing && kind && size === null
  if (size === null && !days && !unknown) return null
  return (
    <span className={cn('block text-[14px] font-normal not-italic leading-snug text-muted-foreground', className)}>
      {size !== null && `${kind?.label} ${sizeText(code, size)}`}
      {unknown && (kind.label === 'Hurdles' ? 'Hurdle height not set' : 'Weight not set')}
      {days?.map((events, i) => (
        <span key={i} className="block">
          <span className="font-semibold">{days.length > 1 ? `Day ${i + 1}` : 'Events'}:</span> {events.join(', ')}
        </span>
      ))}
    </span>
  )
}
