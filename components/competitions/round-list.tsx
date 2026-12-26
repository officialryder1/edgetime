import { Check } from 'lucide-react'
import Link from 'next/link'
import { LinkPending } from '@/components/competitions/link-pending'
import { GenderText } from '@/components/ui/gender-text'
import { cn } from '@/lib/utils'

type ListRound = { id: string; name: string; label: string; time: string; state: 'none' | 'start-list' | 'live' | 'official' }

/** A meet's rounds, summaries and heats by day: a page of its own on phones, a rail beside the results on wide screens. */
export function RoundList({ days, selectedId, path, className }: { days: { heading: string; rounds: ListRound[] }[]; selectedId: string; path: string; className?: string }) {
  return (
    <nav aria-label="Rounds" className={className}>
      <div className="grid gap-8 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:gap-5 lg:overflow-y-auto lg:pr-1">
        {days.map((d) => (
          <section key={d.heading} aria-label={d.heading}>
            <h2 className="border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night lg:mb-1 lg:border-b-0 lg:pb-0 lg:pl-3 lg:text-[16px]">{d.heading}</h2>
            <ul className="divide-y divide-border border-b border-border lg:grid lg:gap-0.5 lg:divide-y-0 lg:border-b-0">
              {d.rounds.map((r) => {
                const active = r.id === selectedId
                return (
                  <li key={r.id}>
                    <Link
                      href={`${path}?round=${r.id}#result`}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 py-3 text-[17px] text-night transition-colors active:bg-ice lg:items-baseline lg:gap-2 lg:rounded-sm lg:border-l-[3px] lg:px-3 lg:py-2 lg:text-[15px]',
                        active ? 'lg:border-sprint lg:bg-ice' : 'lg:border-transparent lg:text-muted-foreground lg:hover:bg-ice/50 lg:hover:text-night',
                      )}
                    >
                      <span className="font-display font-semibold tabular-nums">{r.time}</span>
                      <span className="min-w-0">
                        <span className={cn('block font-semibold', !active && 'lg:font-normal')}>
                          <GenderText>{r.label}</GenderText>
                        </span>
                        <span className="block text-[15px] text-muted-foreground lg:text-sm lg:text-inherit">{r.name}</span>
                      </span>
                      <LinkPending>
                        {r.state === 'official' && <Check aria-label="Official" className="size-5 self-center text-sprint-deep" />}
                        {r.state === 'live' && <span className="font-display font-semibold text-sprint-deep">Live</span>}
                      </LinkPending>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}
