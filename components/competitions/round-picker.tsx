import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { GenderText } from '@/components/ui/gender-text'
import { ROUND_LABEL, type RoundKind } from '@/lib/events'
import { cn } from '@/lib/utils'

type PickerRound = { id: string; kind: RoundKind; label: string; time: string }

/** The day's rounds: a running-order rail on wide screens, a menu on phones. `aside` is the right-hand figure. */
export function RoundPicker({
  rounds,
  selectedId,
  path,
  aside,
}: {
  rounds: PickerRound[]
  selectedId: string
  path: string
  aside: (id: string) => React.ReactNode
}) {
  return (
    <>
      <nav aria-label="Rounds" className="hidden lg:block">
        <ul className="sticky top-6 grid max-h-[calc(100vh-3rem)] gap-0.5 overflow-y-auto pr-1">
          {rounds.map((r) => {
            const active = r.id === selectedId
            return (
              <li key={r.id}>
                <Link
                  href={`${path}?round=${r.id}`}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'grid grid-cols-[3rem_minmax(0,1fr)_auto] items-baseline gap-2 rounded-sm border-l-[3px] px-3 py-2 text-[15px] transition-colors',
                    active ? 'border-sprint bg-ice text-night' : 'border-transparent text-muted-foreground hover:bg-ice/50 hover:text-night',
                  )}
                >
                  <span className="font-display font-semibold tabular-nums">{r.time}</span>
                  <span className="min-w-0">
                    <span className={cn('block', active && 'font-semibold')}><GenderText>{r.label}</GenderText></span>
                    <span className="block text-sm">{ROUND_LABEL[r.kind]}</span>
                  </span>
                  <span className="font-display font-semibold tabular-nums">{aside(r.id)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
      <form className="flex items-end gap-3 lg:hidden" action={path}>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <label htmlFor="round" className="text-[15px] font-semibold text-night">
            Round
          </label>
          <Select id="round" name="round" defaultValue={selectedId}>
            {rounds.map((r) => (
              <option key={r.id} value={r.id}>
                {r.time} {r.label}, {ROUND_LABEL[r.kind]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>
    </>
  )
}
