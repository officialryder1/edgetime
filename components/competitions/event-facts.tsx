import { combinedDays, type EventFactsOf, heightText, standardHurdle } from '@/lib/hurdles'
import { cn } from '@/lib/utils'

/** Under an event's name: how high its hurdles are, or the events a decathlon or heptathlon is made of. Nothing for the rest. */
export function EventFacts({ code, sex, ages, hurdleCm, className }: EventFactsOf & { className?: string }) {
  const cm = hurdleCm ?? standardHurdle(code, sex, ages)
  const days = combinedDays(code, sex, ages)
  if (cm === null && !days) return null
  return (
    <span className={cn('block text-[14px] font-normal not-italic leading-snug text-muted-foreground', className)}>
      {cm !== null && `Hurdles ${heightText(cm)}`}
      {days?.map((events, i) => (
        <span key={i} className="block">
          <span className="font-semibold">Day {i + 1}:</span> {events.join(', ')}
        </span>
      ))}
    </span>
  )
}
