import type { ReactNode } from 'react'
import { Wordmark } from '@/components/site/wordmark'

const SAMPLE = [
  { place: 1, lane: 4, name: 'Chidi Okafor', club: 'Lagos Striders', time: '10.21' },
  { place: 2, lane: 5, name: 'Tunde Bello', club: 'Ibadan AC', time: '10.27' },
  { place: 3, lane: 3, name: 'Emeka Nwosu', club: 'Enugu Rangers AC', time: '10.31' },
]

/** Forms on their own page. From laptops up a blue track panel sits beside the form, with the board the product is about. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[5fr_6fr]">
      <aside
        aria-hidden="true"
        className="relative hidden flex-col justify-between overflow-hidden bg-sprint-deep p-12 text-line lg:flex xl:p-16"
      >
        <span
          className="absolute inset-0"
          style={{ backgroundImage: 'repeating-linear-gradient(180deg, rgb(255 255 255 / .16) 0 2px, transparent 2px 56px)' }}
        />
        <div className="relative">
          <Wordmark tone="white" />
        </div>
        <div className="relative max-w-[30rem]">
          <p className="text-[44px] font-extrabold italic leading-[1.02] tracking-tight xl:text-[52px]">Run the meet. We’ll keep the time.</p>
          <p className="mt-5 max-w-[34ch] text-[18px] leading-relaxed text-line/90">
            Entries, start lists and results for athletics meets, from the finish line to the public board.
          </p>
          <div className="mt-10 rounded-lg bg-night p-1 shadow-[0_24px_50px_-28px_rgba(12,30,48,.9)]">
            <p className="flex items-baseline justify-between px-4 pb-2 pt-3 text-[15px]">
              <span className="font-bold italic">Men’s 100m final</span>
              <span className="text-line/60">Sample</span>
            </p>
            <ul>
              {SAMPLE.map((r) => (
                <li key={r.place} className="grid grid-cols-[2rem_2.25rem_1fr_auto] items-center gap-x-2 border-t border-line/10 px-4 py-2.5">
                  <span className="font-display text-[20px] font-bold tabular-nums">{r.place}</span>
                  <span className="font-display text-[16px] tabular-nums text-line/55">L{r.lane}</span>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate font-semibold">{r.name}</span>
                    <span className="block truncate text-[14px] text-line/60">{r.club}</span>
                  </span>
                  <span className="font-display text-[24px] font-bold tabular-nums text-amber">{r.time}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="relative text-[15px] text-line/75">Athletes, coaches, clubs, schools and federations.</p>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center px-5 py-5 sm:px-8 lg:hidden">
          <Wordmark />
        </header>
        <main className="mx-auto w-full max-w-[440px] flex-1 px-5 pb-16 pt-6 sm:pt-12 lg:flex lg:flex-col lg:justify-center lg:pb-20 lg:pt-12">
          <div>{children}</div>
        </main>
        <div aria-hidden="true" className="h-2 bg-sprint-deep lg:hidden" />
      </div>
    </div>
  )
}
