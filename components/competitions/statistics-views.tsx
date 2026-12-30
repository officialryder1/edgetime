import Link from 'next/link'
import { cn } from '@/lib/utils'

const VIEWS = [
  { key: 'numbers', label: 'Numbers and standings', path: '' },
  { key: 'records', label: 'Records', path: '/records' },
] as const

/** The two halves of the Statistics tab. */
export function StatisticsViews({ id, current }: { id: string; current: (typeof VIEWS)[number]['key'] }) {
  return (
    <nav aria-label="Statistics" className="mt-6">
      <ul className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <li key={v.key}>
            <Link
              href={`/competitions/${id}/statistics${v.path}`}
              aria-current={v.key === current ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center rounded-md border px-4 text-[16px] font-semibold transition-colors',
                v.key === current ? 'border-night bg-night text-line' : 'border-border text-night hover:bg-ice',
              )}
            >
              {v.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
