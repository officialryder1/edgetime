import { cn } from '@/lib/utils'
import { COUNTRY_CODE_SET, countryName } from '@/lib/orgs'

/**
 * A country's flag from /public/flags (flag-icons 7.6.0, MIT), sized to the text around it.
 * Image files rather than emoji, which Windows shows as two letters. Unknown or empty codes show nothing.
 */
export function Flag({ code, className }: { code: string | null | undefined; className?: string }) {
  if (!code || !COUNTRY_CODE_SET.has(code)) return null
  const name = countryName(code)
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static SVGs; the image optimizer adds nothing
    <img
      src={`/flags/${code.toLowerCase()}.svg`}
      alt={name}
      title={name}
      width={16}
      height={12}
      loading="lazy"
      className={cn('inline-block h-[0.8em] w-auto shrink-0 rounded-[2px] align-[-0.06em] shadow-[0_0_0_1px_rgb(0_0_0/0.14)]', className)}
    />
  )
}
