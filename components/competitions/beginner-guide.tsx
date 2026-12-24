'use client'

import { ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react'
import Link from 'next/link'
import { createContext, use, useState, type ReactNode } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { GUIDE } from '@/lib/hosts'
import { cn } from '@/lib/utils'

/** One lesson per page, in the order a meet is run. `todo` names the page's real buttons: change them together. */
const LESSONS = [
  {
    key: 'events',
    title: 'Choose your events',
    todo: [
      'Add your age groups first, for example Senior or U18.',
      'Under Add events, tick the races, jumps and throws you want.',
      'Press Add ticked events.',
    ],
  },
  {
    key: 'schedule',
    title: 'Give each round a time',
    todo: ['Find a round in the list and set its day and start time.', 'Press Save.', 'Big event? Add heats or semifinals with Add round.'],
  },
  {
    key: 'entries',
    title: 'Put athletes in events',
    todo: [
      'Pick an event, then search for an athlete by name.',
      'Tick them and press the Enter button. Not found? Create them from the search.',
      'When athletes sign up themselves, press Accept or Decline.',
    ],
  },
  {
    key: 'participants',
    title: 'Hand out bib numbers',
    todo: ['Choose the first number, for example 100.', 'Press Number athletes without a bib. EdgeTime numbers everyone for you.', 'Print the bib list for the day.'],
  },
  {
    key: 'check-in',
    title: 'See who has arrived',
    todo: ['This one is optional. To use it, press Turn check-in on.', 'On the day, press Check in as each athlete arrives.', 'Those who did not come can be scratched together.'],
  },
  {
    key: 'start-lists',
    title: 'Make heats and lanes',
    todo: ['Pick an event and round.', 'Press Seed start list. EdgeTime puts athletes into heats and lanes.', 'Check it, move anyone you need to, then print it.'],
  },
  {
    key: 'results',
    title: 'Post the results',
    todo: ['After the race, type each time or mark and press Save results.', 'Fans see it at once as provisional.', 'Check it, then press Approve results to make it official. If your meet needs two people, another official does this.'],
  },
  {
    key: 'access',
    title: 'Invite people to help',
    todo: ['Under Invite someone, type their email and choose their job.', 'Send them the invite link.', 'Each person sees only what their job needs.'],
  },
] as const

/** Where someone is in the guide: a lesson's key, `done` after the last one, `off` when closed; null has never seen it. */
type Place = string | null

const GuideContext = createContext<{ place: Place; go: (place: string) => void }>({ place: null, go: () => {} })

/** Remembers the guide's place in a cookie, so the server draws the right card and nothing jumps. */
export function GuideProvider({ initial, children }: { initial: Place; children: ReactNode }) {
  const [place, setPlace] = useState(initial)
  const go = (next: string) => {
    setPlace(next)
    document.cookie = `${GUIDE}=${next}; path=/; max-age=31536000; samesite=lax`
  }
  return <GuideContext value={{ place, go }}>{children}</GuideContext>
}

/** Is a lesson showing on this page? Its own Next button then replaces the page's. */
export function useLesson(current: string) {
  const { place } = use(GuideContext)
  return LESSONS.some((l) => l.key === place) && LESSONS.some((l) => l.key === current)
}

/** The guide for new organizers: an invitation on the overview, a lesson on each page, and the overview again at the end. */
export function BeginnerGuide({ id, current }: { id: string; current: string }) {
  const { place, go } = use(GuideContext)
  const base = `/competitions/${id}`
  const saved = LESSONS.find((l) => l.key === place)
  const at = LESSONS.findIndex((l) => l.key === current)

  if (saved && at >= 0) {
    const lesson = LESSONS[at]!
    const back = LESSONS[at - 1]
    const next = LESSONS[at + 1]
    return (
      <Card>
        <div className="flex items-start justify-between gap-4">
          <p className="text-[15px] font-medium text-muted-foreground">
            Lesson {at + 1} of {LESSONS.length}
          </p>
          <CloseButton onClick={() => go('off')} />
        </div>
        <div aria-hidden="true" className="mt-2 flex gap-1">
          {LESSONS.map((l, i) => (
            <span key={l.key} className={cn('h-1.5 flex-1 rounded-full', i <= at ? 'bg-sprint-deep' : 'bg-night/15')} />
          ))}
        </div>
        <h3 className="mt-4 text-[20px] font-bold italic text-night">{lesson.title}</h3>
        <ol className="mt-2 grid max-w-[62ch] list-decimal gap-1.5 pl-5 text-[16px] text-night marker:font-semibold marker:text-sprint-deep">
          {lesson.todo.map((t) => (
            <li key={t} className="pl-1">
              {t}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[15px] text-muted-foreground">Try it below now, or read on and come back later.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href={next ? `${base}/${next.key}` : base} onClick={() => go(next ? next.key : 'done')} className={buttonVariants()}>
            {next ? `Next: ${next.title}` : 'Finish and go to Overview'}
            <ChevronRight aria-hidden="true" />
          </Link>
          {back && (
            <Link href={`${base}/${back.key}`} onClick={() => go(back.key)} className={buttonVariants({ variant: 'ghost' })}>
              <ChevronLeft aria-hidden="true" />
              Back
            </Link>
          )}
        </div>
      </Card>
    )
  }

  if (saved) {
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold text-night">You are in the middle of the beginner guide.</p>
          <div className="flex items-center gap-2">
            <Link href={`${base}/${saved.key}`} className={buttonVariants()}>
              Continue: {saved.title}
            </Link>
            <CloseButton onClick={() => go('off')} />
          </div>
        </div>
      </Card>
    )
  }

  if (current !== 'overview') return null
  const start = LESSONS[0]

  if (place === 'done') {
    return (
      <Card>
        <h2 className="text-[20px] font-bold italic text-night">You have finished the guide</h2>
        <p className="mt-1.5 max-w-[62ch] text-[16px] text-night">
          This is the Overview, your starting point for the meet. Follow the steps under Get the meet ready: the blue one is always next. Pages marked
          Optional can wait.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href="#steps" onClick={() => go('off')} className={buttonVariants()}>
            Show me the steps
          </a>
          <Link href={`${base}/${start.key}`} onClick={() => go(start.key)} className={buttonVariants({ variant: 'ghost' })}>
            Start the guide again
          </Link>
        </div>
      </Card>
    )
  }

  if (place === 'off') {
    return (
      <Link
        href={`${base}/${start.key}`}
        onClick={() => go(start.key)}
        className="crumb mt-5 inline-flex items-center gap-2 text-[15px] font-semibold text-sprint-deep underline-offset-4 hover:underline print:hidden"
      >
        <Lightbulb aria-hidden="true" className="size-4" />
        Open the beginner guide
      </Link>
    )
  }

  return (
    <Card>
      <h2 className="text-[20px] font-bold italic text-night">New to EdgeTime? Take the beginner guide</h2>
      <p className="mt-1.5 max-w-[62ch] text-[16px] text-night">
        {LESSONS.length} short lessons, one on each page, from choosing events to posting results. Then it brings you back here. Nothing changes in your meet unless
        you press a button on the page.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href={`${base}/${start.key}`} onClick={() => go(start.key)} className={buttonVariants()}>
          Start the guide
        </Link>
        <Button type="button" variant="ghost" onClick={() => go('off')}>
          Not now
        </Button>
      </div>
    </Card>
  )
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Beginner guide" className="mt-6 rounded-lg border border-sprint/40 bg-ice p-4 sm:p-6 print:hidden">
      {children}
    </section>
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
