'use client'

import { ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Lightbulb, LocateFixed, RotateCcw, X } from 'lucide-react'
import Image from 'next/image'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, use, useState, type CSSProperties, type ReactNode } from 'react'
import { play, SCENES } from '@/components/competitions/guide-scenes'
import { Button, buttonVariants } from '@/components/ui/button'
import { GUIDE } from '@/lib/hosts'

/**
 * One lesson per page, in the order a meet is run. `todo` names the page's real buttons: change them together.
 * `where` finds the part of the page it is about, and `missing` says why that part may not be there yet.
 */
const LESSONS = [
  {
    key: 'events',
    where: '[aria-labelledby="add-events"]',
    missing: 'This part is not on the page right now.',
    title: 'Choose your events',
    todo: [
      'Pick Men, Women or Mixed.',
      'Tick the races, jumps and throws you want. Each tick saves by itself.',
      'Age groups come next, on the Schedule page.',
    ],
  },
  {
    key: 'schedule',
    where: 'li:has([name="date"])',
    missing: 'Your rounds appear here once you have added events.',
    title: 'Set age groups and times',
    todo: ['Press Choose age groups, and tick the ones your events are for, for example Senior or U18.', 'Set each round’s day and start time. It saves by itself. Tick several rounds to set them together.', 'Big event? Press the plus on its row to add heats or a semi-final.'],
  },
  {
    key: 'entries',
    where: '[aria-labelledby="add-entries"]',
    missing: 'This appears once you have added events.',
    title: 'Put athletes in events',
    todo: [
      'Pick an event, then search for an athlete by name.',
      'Tick them and press the Enter button. Not found? Create them from the search.',
      'When athletes sign up themselves, press Requests at the top, tick them and press Accept.',
    ],
  },
  {
    key: 'participants',
    where: '[aria-labelledby="bibs"]',
    missing: 'Bib numbers appear here once athletes are entered.',
    title: 'Hand out bib numbers',
    todo: ['Press Number athletes without a bib.', 'Choose the first number, for example 1 or 100. EdgeTime numbers everyone for you.', 'Print the bib list for the day.'],
  },
  {
    key: 'check-in',
    where: '[aria-labelledby="mode"]',
    missing: 'This part is not on the page right now.',
    title: 'See who has arrived',
    todo: ['This one is optional. To use it, press Turn check-in on.', 'On the day, press the tick for each athlete who is here, and the X for each one who is absent.', 'When everyone in an event is marked, press Save. Absent athletes show as DNS.'],
  },
  {
    key: 'start-lists',
    where: '[aria-labelledby="seed"], [aria-labelledby^="heat-"]',
    missing: 'This appears once athletes are entered in the event.',
    title: 'Make heats and lanes',
    todo: ['Pick an event and round.', 'Press Seed start list. EdgeTime puts athletes into heats and lanes.', 'Check it, move anyone you need to, then print it.'],
  },
  {
    key: 'results',
    where: '[aria-labelledby^="heat-"]',
    missing: 'The boxes for times appear here once the start list is made.',
    title: 'Post the results',
    todo: ['After the race, pick it in the list and type each time or mark. Every box saves by itself.', 'Fans see it at once as provisional.', 'Check it, then switch Checked on to make it official. If your meet needs two people, another official does this.'],
  },
  {
    key: 'access',
    where: '[aria-labelledby="invite"]',
    missing: 'This part is not on the page right now.',
    title: 'Invite people to help',
    todo: ['Under Invite someone, type their email and choose their job.', 'Send them the invite link.', 'Each person sees only what their job needs.'],
  },
] as const

/** Where someone is in the guide: a lesson's key, `done` after the last one, `off` when closed; null has never seen it. */
type Place = string | null

/** `from` is the lesson just left (0 before the first), so the horse runs from there; null after a reload, when it stands still. */
const GuideContext = createContext<{ place: Place; from: number | null; go: (place: string, from?: number) => void }>({ place: null, from: null, go: () => {} })

/** Remembers the guide's place in a cookie, so the server draws the right card and nothing jumps. */
export function GuideProvider({ initial, children }: { initial: Place; children: ReactNode }) {
  const pathname = usePathname()
  const [{ place, from }, setGuide] = useState<{ place: Place; from: number | null }>({ place: initial, from: null })
  // A link (it passes `left`) moves the guide on when its page arrives, so the card pressed stays up while it loads.
  const [coming, setComing] = useState<{ place: string; from: number; leaving: string } | null>(null)
  if (coming && pathname !== coming.leaving) {
    setComing(null)
    setGuide({ place: coming.place, from: coming.from })
  }
  const go = (next: string, left?: number) => {
    if (left === undefined) {
      setComing(null)
      setGuide({ place: next, from: null })
    } else setComing({ place: next, from: left, leaving: pathname })
    document.cookie = `${GUIDE}=${next}; path=/; max-age=31536000; samesite=lax`
  }
  return <GuideContext value={{ place, from, go }}>{children}</GuideContext>
}

/** Is a lesson showing on this page? Its own Next button then replaces the page's. */
export function useLesson(current: string) {
  const { place } = use(GuideContext)
  return LESSONS.some((l) => l.key === place) && LESSONS.some((l) => l.key === current)
}

/** The guide for new organizers: an invitation on the overview, a lesson on each page, and the overview again at the end. */
export function BeginnerGuide({ id, current }: { id: string; current: string }) {
  const { place, from, go } = use(GuideContext)
  const base = `/competitions/${id}`
  const saved = LESSONS.find((l) => l.key === place)
  const at = LESSONS.findIndex((l) => l.key === current)

  if (saved && at >= 0) {
    const lesson = LESSONS[at]!
    const back = LESSONS[at - 1]
    const next = LESSONS[at + 1]
    return (
      <Card>
        <Track at={at + 1} from={place === current ? from : null} label={`Lesson ${at + 1} of ${LESSONS.length}`} onClose={() => go('off')} />
        <div className="grid gap-x-8 gap-y-5 p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_17rem] md:items-start">
          <div className="min-w-0">
            <h3 className="text-[22px] font-bold italic leading-tight text-night">{lesson.title}</h3>
            <div className="mt-3">
              <Steps todo={lesson.todo} />
            </div>
            <ShowWhere lesson={lesson} />
          </div>
          <Scene name={lesson.key} />
          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <Link href={next ? `${base}/${next.key}` : base} onClick={() => go(next ? next.key : 'done', at + 1)} className={buttonVariants()}>
              <Opening>{next ? `Next: ${next.title}` : 'Finish and go to Overview'}</Opening>
              <ChevronRight aria-hidden="true" />
            </Link>
            {back && (
              <Link href={`${base}/${back.key}`} onClick={() => go(back.key, at + 1)} className={buttonVariants({ variant: 'ghost', className: 'hover:bg-line' })}>
                <ChevronLeft aria-hidden="true" />
                <Opening>Back</Opening>
              </Link>
            )}
          </div>
        </div>
      </Card>
    )
  }

  if (saved) {
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
          <p className="font-semibold text-night">You are in the middle of the beginner guide.</p>
          <div className="flex items-center gap-2">
            <Link href={`${base}/${saved.key}`} className={buttonVariants()}>
              <Opening>{`Continue: ${saved.title}`}</Opening>
            </Link>
            <CloseButton onClick={() => go('off')} />
          </div>
        </div>
      </Card>
    )
  }

  if (at >= 0) {
    return (
      <Button type="button" variant="outline" onClick={() => go(current)} className="mt-5 print:hidden">
        <CircleHelp aria-hidden="true" />
        Help with this page
      </Button>
    )
  }

  if (current !== 'overview') return null
  const start = LESSONS[0]

  if (place === 'done') {
    return (
      <Card>
        <Track at={LESSONS.length + 1} from={from} label="Finished" celebrate />
        <div className="p-4 sm:p-6">
          <h2 className="text-[22px] font-bold italic text-night">You have finished the guide</h2>
          <p className="mt-1.5 max-w-[62ch] text-[16px] text-night">
            This is the Overview, your starting point for the meet. Follow the steps under Get the meet ready: the blue one is always next. Pages marked
            Optional can wait. You can come back to any lesson from Help in the menu.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href="#steps" onClick={() => go('off')} className={buttonVariants()}>
              Show me the steps
            </a>
            <Link href={`${base}/${start.key}`} onClick={() => go(start.key, 0)} className={buttonVariants({ variant: 'ghost' })}>
              <Opening>Start the guide again</Opening>
            </Link>
          </div>
        </div>
      </Card>
    )
  }

  if (place === 'off') {
    return (
      <Link
        href={`${base}/${start.key}`}
        onClick={() => go(start.key, 0)}
        className="crumb mt-5 inline-flex items-center gap-2 text-[15px] font-semibold text-sprint-deep underline-offset-4 hover:underline print:hidden"
      >
        <Lightbulb aria-hidden="true" className="size-4" />
        <Opening>Open the beginner guide</Opening>
      </Link>
    )
  }

  return (
    <Card>
      <Track at={0} from={null} label="Beginner guide" />
      <div className="p-4 sm:p-6">
        <h2 className="text-[22px] font-bold italic leading-tight text-night">New to EdgeTime? Run through the beginner guide</h2>
        <p className="mt-1.5 max-w-[62ch] text-[16px] text-night">
          {LESSONS.length} short lessons with moving examples, one on each page, from choosing events to posting results. Then it brings you back here. Nothing changes in your meet unless
          you press a button on the page. It is always under Help in the menu too.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href={`${base}/${start.key}`} onClick={() => go(start.key, 0)} className={buttonVariants()}>
            <Opening>Start the guide</Opening>
          </Link>
          <Button type="button" variant="ghost" onClick={() => go('off')}>
            Not now
          </Button>
        </div>
      </div>
    </Card>
  )
}

/** The Help page: every lesson to read on the spot, or to open on its real page in `meet`. */
export function HelpLessons({ meet }: { meet: { id: string; name: string } | null }) {
  const { go } = use(GuideContext)
  const [open, setOpen] = useState<string | null>(null)
  const start = LESSONS[0]
  const href = (key: string) => `/competitions/${meet?.id}/${key}`
  return (
    <div className="guide-motion mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-lg border border-sprint/40 bg-ice p-4 sm:px-6">
        <p className="max-w-[56ch] text-[16px] text-night">
          {meet ? (
            <>
              Lessons open in <strong className="font-semibold">{meet.name}</strong>. Nothing in it changes unless you press a button on the page.
            </>
          ) : (
            'You can read every lesson here. Create a competition to follow them on the real pages.'
          )}
        </p>
        {meet ? (
          <Link href={href(start.key)} onClick={() => go(start.key, 0)} className={buttonVariants()}>
            <Opening>Start from lesson 1</Opening>
          </Link>
        ) : (
          <Link href="/competitions/new" className={buttonVariants()}>
            <Opening>Create a competition</Opening>
          </Link>
        )}
      </div>
      <ol className="mt-6 divide-y divide-border border-y border-border">
        {LESSONS.map((l, i) => {
          const shown = open === l.key
          return (
            <li key={l.key}>
              <h2>
                <button
                  type="button"
                  aria-expanded={shown}
                  aria-controls={`help-${l.key}`}
                  onClick={() => setOpen(shown ? null : l.key)}
                  className="flex min-h-14 w-full items-center gap-4 px-1 py-2 text-left text-[18px] font-semibold text-night hover:text-sprint-deep"
                >
                  <span className="w-6 shrink-0 text-center font-display text-[24px] font-bold tabular-nums text-sprint-deep">{i + 1}</span>
                  <span className="flex-1">{l.title}</span>
                  <ChevronDown aria-hidden="true" className={`size-5 shrink-0 transition-transform motion-reduce:transition-none ${shown ? 'rotate-180' : ''}`} />
                </button>
              </h2>
              <div id={`help-${l.key}`} hidden={!shown}>
                {shown && (
                  <div className="grid gap-x-8 gap-y-4 pb-6 pt-1 md:grid-cols-[minmax(0,1fr)_17rem] md:items-start md:pl-11">
                    <div>
                      <Steps todo={l.todo} />
                      {meet && (
                        <Link href={href(l.key)} onClick={() => go(l.key, i)} className={buttonVariants({ variant: 'outline', className: 'mt-4' })}>
                          <Opening>Show me on the page</Opening>
                          <ChevronRight aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    <Scene name={l.key} />
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Steps({ todo }: { todo: readonly string[] }) {
  return (
    <ol className="grid list-decimal gap-1.5 pl-5 text-[16px] text-night marker:font-semibold marker:text-sprint-deep">
      {todo.map((t) => (
        <li key={t} className="pl-1">
          {t}
        </li>
      ))}
    </ol>
  )
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Beginner guide" className="guide-motion mt-6 overflow-hidden rounded-lg border border-sprint/40 bg-ice print:hidden">
      {children}
    </section>
  )
}

/** A link's words, swapped for "Opening…" from the press until its page arrives. */
function Opening({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus()
  return <span aria-live="polite">{pending ? 'Opening…' : children}</span>
}

/** The guide's progress as a race: the EdgeTime horse runs from the lesson just left to this one, up to the finish line. */
function Track({ at, from, label, celebrate = false, onClose }: { at: number; from: number | null; label: string; celebrate?: boolean; onClose?: () => void }) {
  const share = (n: number) => `${(n / (LESSONS.length + 1)) * 100}%`
  const moves = from !== null && from !== at
  const run = (name: string): CSSProperties => (moves ? play(name, 200, 1300) : {})
  return (
    <div className="bg-night px-4 pb-3 pt-2 text-white sm:px-6">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <p className="text-[16px] font-semibold">{label}</p>
        {onClose && (
          <Button type="button" variant="ghost" size="sm" onClick={onClose} className="-mr-2 shrink-0 text-white hover:bg-white/10 hover:text-white">
            <X aria-hidden="true" />
            Close guide
          </Button>
        )}
      </div>
      <div aria-hidden="true" className="relative h-14 border-y border-white/25 pr-3">
        <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/25" />
        <span className="absolute inset-y-0 right-0 w-3 bg-[repeating-conic-gradient(#fff_0_25%,#0c1e30_0_50%)] bg-[length:12px_12px]" />
        {/* The horse is 3.5rem wide, so its run ends with its nose on the line. */}
        <div className="relative mr-14 h-full" style={{ '--from': share(from ?? at) } as CSSProperties}>
          <span className="absolute bottom-1 left-0 h-1 rounded-full bg-sprint" style={{ width: share(at), ...run('trail') }} />
          <span className="absolute bottom-2.5" style={{ left: share(at), ...run('run') }}>
            <Image
              src="/brand/edgetime-mark-white.png"
              alt=""
              width={655}
              height={417}
              className="h-auto w-14 max-w-none"
              style={moves ? { animation: 'guide-gallop 260ms ease-in-out 200ms 5' } : undefined}
            />
          </span>
        </div>
        {celebrate && moves && CONFETTI.map((c, i) => <span key={i} className="absolute right-6 top-1/2 h-2.5 w-1.5 rounded-[1px] opacity-0" style={{ background: c.colour, '--x': c.x, '--y': c.y, animation: `guide-confetti 1500ms ease-out ${1350 + (i % 4) * 60}ms backwards` } as CSSProperties} />)}
      </div>
    </div>
  )
}

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  colour: ['#009bff', '#f4b41a', '#ffffff', '#e0182b'][i % 4],
  x: `${-20 - ((i * 53) % 260)}px`,
  y: `${-60 + ((i * 37) % 130)}px`,
}))

/** A short acted-out example of the lesson. It plays once; the words beside it say the same, so screen readers skip it. */
function Scene({ name }: { name: string }) {
  const [round, setRound] = useState(0)
  return (
    <div className="order-first min-w-0 md:order-none">
      <div key={round} aria-hidden="true" className="grid h-40 content-center overflow-hidden rounded-md border border-border bg-line px-4 text-[16px] leading-snug text-night">
        {SCENES[name]}
      </div>
      <div className="mt-1 flex min-h-11 items-center justify-between gap-3 text-[15px] text-muted-foreground md:min-h-9">
        Example
        <Button type="button" variant="ghost" size="sm" onClick={() => setRound(round + 1)} className="-mr-2 hover:bg-line motion-reduce:hidden">
          <RotateCcw aria-hidden="true" />
          Play again
        </Button>
      </div>
    </div>
  )
}

/** Scrolls to the part of the page the lesson is about and lights it up. */
function ShowWhere({ lesson }: { lesson: { where: string; missing: string } }) {
  const [missing, setMissing] = useState(false)
  const show = () => {
    const part = document.querySelector<HTMLElement>(`main :is(${lesson.where})`)
    setMissing(!part)
    if (!part) return
    part.classList.remove('guide-spot')
    void part.offsetWidth // restarts the glow on a second press
    part.classList.add('guide-spot')
    part.tabIndex = -1
    part.focus({ preventScroll: true })
    part.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <div className="mt-4">
      <Button type="button" variant="outline" onClick={show} className="border-sprint-deep bg-line text-sprint-deep">
        <LocateFixed aria-hidden="true" />
        Show me where
      </Button>
      <p role="status" className="mt-2 text-[15px] text-night empty:hidden">
        {missing && lesson.missing}
      </p>
    </div>
  )
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className="-my-2 -mr-2 shrink-0 hover:bg-line">
      <X aria-hidden="true" />
      Close guide
    </Button>
  )
}
