import Link from 'next/link'

export function Wordmark({ tone = 'blue', href = '/', label = 'EdgeTime home' }: { tone?: 'blue' | 'white'; href?: string; label?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" aria-label={label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/brand/edgetime-mark-${tone}.png`} alt="" width="52" height="33" className="h-[33px] w-auto" />
      <span className={`text-[22px] font-extrabold italic leading-none tracking-tight ${tone === 'blue' ? 'text-sprint' : 'text-line'}`}>
        EDGETIME
      </span>
    </Link>
  )
}
