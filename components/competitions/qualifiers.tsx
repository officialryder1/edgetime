import { Avatar } from '@/components/ui/avatar'
import { Flag } from '@/components/ui/flag'
import { nameColor, type AthleteSex } from '@/lib/athletes'
import { cn } from '@/lib/utils'

export type Qualifier = { entryId: string; name: string; detail: string; countryCode: string | null; photo?: string; sex: AthleteSex | null; mark: string; q: 'Q' | 'q'; scratched: boolean }

/** Everyone who goes through to a round that has no start list yet, best first: the order they are seeded in. */
export function Qualifiers({ roundName, markName, rows }: { roundName: string; markName: string; rows: Qualifier[] }) {
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="qualified" className="mt-10">
      <h3 id="qualified" className="border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">
        {roundName} summary: {rows.length} qualified
      </h3>
      <table className="w-full table-fixed text-left">
        <thead className="text-[14px] text-muted-foreground">
          <tr className="border-b border-border">
            <th className="w-9 py-2 pl-1 font-semibold">
              <span className="sr-only">Rank</span>
            </th>
            <th className="py-2 font-semibold">Name</th>
            <th className="w-24 py-2 pr-3 text-right font-semibold">{markName}</th>
            <th className="w-8 py-2 pr-1 text-right font-semibold">
              <span className="sr-only">Through on place (Q) or on {markName.toLowerCase()} (q)</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.entryId} className="border-b border-border">
              <td className="py-2.5 pl-1 font-display text-[18px] font-bold tabular-nums text-night">{i + 1}</td>
              <td className="py-2.5 pr-3">
                <span className="flex items-center gap-2 font-semibold text-night">
                  <Avatar name={r.name} src={r.photo} className="size-8 text-[13px]" />
                  <Flag code={r.countryCode} />
                  <span className={cn('min-w-0 break-words leading-snug', nameColor(r.sex))}>{r.name}</span>
                </span>
                <span className="block truncate text-[14px] text-muted-foreground">
                  {r.detail}
                  {r.scratched && ', scratched'}
                </span>
              </td>
              <td className="py-2.5 pr-3 text-right font-display text-[18px] tabular-nums text-night">{r.mark}</td>
              <td className="py-2.5 pr-1 text-right font-display text-[18px] font-bold text-sprint-deep">{r.q}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
