import Image from 'next/image'
import { cn } from '@/lib/utils'

/** A profile picture, or the person's initials. Decorative: the name always stands beside it. Size it with className. */
export function Avatar({ src, name, className }: { src?: string | null; name: string; className?: string }) {
  const shape = cn('size-10 shrink-0 rounded-full', className)
  // Unoptimized: the link is private and expires, so the image optimizer must not keep a copy.
  if (src) return <Image src={src} alt="" width={96} height={96} unoptimized className={cn(shape, 'bg-ice object-cover')} />
  const initials = name.split(/[\s,]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
  return (
    <span aria-hidden="true" className={cn(shape, 'inline-flex items-center justify-center bg-ice font-display font-bold text-sprint-deep')}>
      {initials}
    </span>
  )
}
