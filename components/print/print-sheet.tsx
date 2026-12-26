import Link from 'next/link'
import { PrintButton } from '@/components/print/print-button'
import { formatCompetitionDay } from '@/lib/competitions'
import { COUNTRY_CODE_SET, countryName } from '@/lib/orgs'

// Table cell classes shared by the print pages: thin rules, black on white.
export const TH = 'border-b border-black px-2 py-1 text-left text-[12px] font-semibold uppercase tracking-wide'
export const TD = 'border-b border-black/20 px-2 py-1.5 align-top'
export const NUM = 'font-display tabular-nums'

/** On paper the country is written out instead of its flag. */
export const printCountry = (code: string | null | undefined) => (code && COUNTRY_CODE_SET.has(code) ? countryName(code) : '—')

type Competition = { name: string; venue_name: string | null; city: string | null; starts_at: string; ends_at: string | null; timezone: string }

/**
 * A white A4 sheet with the Download PDF button above it. On paper only the sheet prints: the console around it is
 * hidden (print:hidden) and the sheet loses its frame.
 */
export function PrintSheet({
  competition: c,
  back,
  title,
  subtitle,
  children,
}: {
  competition: Competition
  back: { href: string; label: string }
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  const first = formatCompetitionDay(c.starts_at, c.timezone)
  const last = c.ends_at ? formatCompetitionDay(c.ends_at, c.timezone) : first
  const where = [c.venue_name, c.city].filter(Boolean).join(', ')
  return (
    <main className="flex-1 px-3 pb-16 pt-6 sm:px-8 print:p-0">
      <div className="mx-auto mb-5 flex max-w-[210mm] flex-wrap items-start justify-between gap-4 print:hidden">
        <Link href={back.href} className="py-2.5 text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">
          {back.label}
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-[210mm] border border-black/15 bg-white p-4 text-black shadow-sm sm:p-10 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="border-b-2 border-[#0c1e30] pb-3">
          <p className="text-[15px] font-semibold text-[#0068b8] print:text-black">{c.name}</p>
          <p className="text-[14px]">
            {[where, first === last ? first : `${first} to ${last}`].filter(Boolean).join(' · ')}
          </p>
          <h1 className="mt-2 font-display text-[28px] font-bold italic leading-tight text-[#0c1e30] print:text-black">{title}</h1>
          {subtitle && <p className="text-[15px] font-semibold">{subtitle}</p>}
        </header>
        {children}
        <footer className="mt-8 border-t border-black/30 pt-2 text-[12px] text-black/70">Made with EdgeTime</footer>
      </article>
    </main>
  )
}

/** Each heat stays on one page where it fits; wide tables scroll on a phone, never on paper. */
export function PrintTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full border-collapse text-[14px]">{children}</table>
    </div>
  )
}
