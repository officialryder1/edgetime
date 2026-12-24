import { Check, MousePointer2, Search } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Flag } from '@/components/ui/flag'
import { cn } from '@/lib/utils'

/** Plays one of the guide's keyframes (app/globals.css) once. The markup itself is the last frame, for reduced motion. */
export const play = (name: string, delay: number, ms = 450): CSSProperties => ({ animation: `guide-${name} ${ms}ms cubic-bezier(.2,.8,.2,1) ${delay}ms both` })

const Tick = ({ at }: { at: number }) => (
  <span className="grid size-5 shrink-0 place-items-center rounded border-2 border-sprint-deep">
    <span className="grid size-full place-items-center bg-sprint-deep text-white" style={play('pop', at)}>
      <Check className="size-3.5" strokeWidth={3.5} />
    </span>
  </span>
)

const Pointer = ({ at }: { at: number }) => (
  <MousePointer2 className="absolute -bottom-3 -right-2 size-5 fill-night text-white" style={play('point', at, 600)} />
)

const FakeButton = ({ children, at }: { children: ReactNode; at: number }) => (
  <span className="relative justify-self-start">
    <span className="block rounded-md bg-sprint-deep px-3 py-1 text-[14px] font-medium text-white" style={play('press', at + 500, 350)}>
      {children}
    </span>
    <Pointer at={at} />
  </span>
)

const Name = ({ woman, children }: { woman?: boolean; children: string }) => (
  <span className={cn('whitespace-nowrap font-semibold', woman ? 'text-women' : 'text-men')}>{children}</span>
)

const NAMES = [
  { name: 'Ada OKAFOR', woman: true },
  { name: 'Bola ADEYEMI', woman: true },
  { name: 'Nneka EZE', woman: true },
]

/** What each lesson looks like when done, acted out in a few seconds with made-up names. */
export const SCENES: Record<string, ReactNode> = {
  events: (
    <div className="grid gap-2">
      {['100m', 'Long jump', 'Shot put'].map((e, i) => (
        <span key={e} className="flex items-center gap-3 font-semibold">
          <Tick at={500 + i * 450} />
          {e}
        </span>
      ))}
      <FakeButton at={1900}>Add ticked events</FakeButton>
    </div>
  ),
  schedule: (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 80 80" className="size-20 shrink-0">
        <circle cx="40" cy="40" r="36" className="fill-white stroke-night" strokeWidth="5" />
        {[0, 90, 180, 270].map((d) => (
          <line key={d} x1="40" y1="10" x2="40" y2="15" className="stroke-night" strokeWidth="3" transform={`rotate(${d} 40 40)`} />
        ))}
        <g style={{ ...play('hour', 300, 2200), transformOrigin: '40px 40px' }}>
          <line x1="40" y1="40" x2="26" y2="32" className="stroke-night" strokeWidth="5" strokeLinecap="round" />
        </g>
        <g style={{ ...play('minute', 300, 2200), transformOrigin: '40px 40px' }}>
          <line x1="40" y1="40" x2="40" y2="17" className="stroke-sprint" strokeWidth="4" strokeLinecap="round" />
        </g>
      </svg>
      <div className="grid gap-1.5">
        {[
          ['09:00', '100m heats'],
          ['10:30', 'Long jump'],
          ['14:00', '100m final'],
        ].map(([time, what], i) => (
          <span key={time} className="flex gap-3 whitespace-nowrap" style={play('rise', 700 + i * 600)}>
            <span className="font-display font-bold tabular-nums text-sprint-deep">{time}</span>
            {what}
          </span>
        ))}
      </div>
    </div>
  ),
  entries: (
    <div className="grid gap-2.5">
      <span className="flex h-9 items-center gap-2 rounded-md border border-input px-3">
        <Search className="size-4 text-muted-foreground" />
        <span style={play('type', 400, 900)}>Ada Okafor</span>
      </span>
      <span className="flex items-center gap-2.5 rounded-md bg-ice px-3 py-1.5" style={play('rise', 1400)}>
        <Tick at={2000} />
        <Flag code="NG" />
        <Name woman>Ada OKAFOR</Name>
      </span>
      <FakeButton at={2400}>Enter 1 athlete</FakeButton>
    </div>
  ),
  participants: (
    <div className="flex justify-center gap-3">
      {[100, 101, 102].map((n, i) => (
        <span key={n} className="relative grid h-20 w-[4.75rem] place-items-center rounded border border-input bg-white shadow-md" style={play('drop', 400 + i * 450, 600)}>
          <span className="absolute inset-x-0 top-0 h-4 rounded-t bg-sprint" />
          {['left-1.5 top-1', 'right-1.5 top-1', 'bottom-1 left-1.5', 'bottom-1 right-1.5'].map((c) => (
            <span key={c} className={cn('absolute size-1.5 rounded-full bg-night/60', c)} />
          ))}
          <span className="pt-2 font-display text-[32px] font-bold leading-none tabular-nums">{n}</span>
        </span>
      ))}
    </div>
  ),
  'check-in': (
    <div className="grid gap-2">
      {NAMES.map(({ name, woman }, i) => (
        <span key={name} className="flex items-center justify-between gap-3">
          <Name woman={woman}>{name}</Name>
          <span className="flex items-center gap-1 rounded-full bg-sprint-deep px-2.5 py-0.5 text-[14px] font-medium text-white" style={play('pop', 600 + i * 700)}>
            <Check className="size-3.5" strokeWidth={3} />
            Here
          </span>
        </span>
      ))}
    </div>
  ),
  'start-lists': (
    <div className="-mx-1 grid gap-1 rounded-md bg-[#b5472f] p-1.5">
      {[3, 4, 5].map((lane, i) => (
        <span key={lane} className="flex items-center gap-2.5 overflow-hidden border-b border-white/70 pb-1 last:border-0 last:pb-0">
          <span className="w-5 text-center font-display text-[20px] font-bold leading-none text-white">{lane}</span>
          <span className="rounded bg-white px-2 py-0.5" style={play('slide', 500 + i * 500, 700)}>
            <Name woman={NAMES[i]!.woman}>{NAMES[i]!.name}</Name>
          </span>
        </span>
      ))}
    </div>
  ),
  results: (
    <div className="-mx-1 grid gap-1 rounded-md bg-night px-3 py-2 text-white">
      {['11.52', '11.68', '11.90'].map((time, i) => (
        <span key={time} className="flex items-center justify-between gap-3" style={play('rise', 400 + i * 450)}>
          <span className="whitespace-nowrap">
            <span className="mr-2 font-display font-bold">{i + 1}</span>
            {NAMES[i]!.name}
          </span>
          <span className="font-display text-[20px] font-bold leading-tight tabular-nums text-amber">{time}</span>
        </span>
      ))}
      <span className="mt-1 justify-self-end rounded bg-sprint-deep px-2.5 text-[15px] font-semibold" style={play('stamp', 2100, 500)}>
        Official
      </span>
    </div>
  ),
  access: (
    <div className="grid grid-cols-[auto_1.75rem_1fr] items-center gap-y-2">
      <span className="row-span-3 grid size-14 place-items-center rounded-full bg-night font-semibold text-white">You</span>
      {['Manager', 'Referee', 'Results official'].map((job, i) => (
        <span key={job} className="col-span-2 col-start-2 grid grid-cols-subgrid items-center">
          <span className="h-0.5 origin-left bg-sprint" style={play('draw', 400 + i * 600, 350)} />
          <span className="justify-self-start whitespace-nowrap rounded-full border border-sprint bg-ice px-3 py-0.5 font-medium" style={play('pop', 700 + i * 600)}>
            {job}
          </span>
        </span>
      ))}
    </div>
  ),
}
