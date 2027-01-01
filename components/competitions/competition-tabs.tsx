'use client'

import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { BeginnerGuide, useLesson } from '@/components/competitions/beginner-guide'
import { centerCurrent, cn } from '@/lib/utils'

/**
 * The sections of one competition, in the client's order (the same as COMPETITION_SECTIONS). `step` orders the ones a meet goes through (for the Next link); the rest, and any
 * marked `optional`, are labelled Optional.
 * `help` is the one plain sentence shown under the section's title, written so a first-time helper understands it.
 */
const TABS = [
  { key: 'overview', label: 'Overview', path: '' },
  {
    key: 'details',
    label: 'Details',
    path: '/details',
    step: 0,
    help: 'Everything about the meet itself, on one page: its name, dates, place, contact, registration, sponsor and settings. Each change saves by itself as soon as you leave the box.',
  },
  {
    key: 'check-in',
    label: 'Check-in',
    path: '/check-in',
    staffOnly: true,
    step: 5,
    optional: true,
    help: 'On the day, tick each athlete who is here and put an X on each one who is absent, event by event. It is made for a phone. To correct a mistake, press the other one. When everyone in an event is marked, press Save. A call room referee gets this page only. Absent athletes show as DNS on the start list and in the results, are left off new start lists and are not sent to the timing system. With check-in switched on, only those who are here go into the first-round start lists.',
  },
  {
    key: 'events',
    label: 'Events',
    path: '/events',
    step: 1,
    help: 'Pick the races and field events your meet will have, such as the 100m or the long jump, for women, men or mixed. Everything else is built on this list.',
  },
  {
    key: 'schedule',
    label: 'Schedule',
    path: '/schedule',
    step: 2,
    help: 'Choose the age groups of each event, and give every round a day and a start time, so athletes know when to warm up and fans know when to watch.',
  },
  {
    key: 'entries',
    label: 'Entries',
    path: '/entries',
    staffOnly: true,
    step: 3,
    help: 'Everyone signed up to compete, event by event. Press Requests to accept or decline those who asked on the public site. You can also add athletes yourself, or scratch someone who can no longer take part.',
  },
  {
    key: 'participants',
    label: 'Participants',
    title: 'Participants and bibs',
    path: '/participants',
    staffOnly: true,
    step: 4,
    help: 'Every athlete in the meet in one list, with their club and bib number (the number they pin on their vest). Hand out bib numbers and print the list here.',
  },
  {
    key: 'start-lists',
    label: 'Start lists',
    path: '/start-lists',
    staffOnly: true,
    step: 6,
    help: 'Who runs in which heat and lane, or jumps and throws in which order. EdgeTime fills them in from the entries; move people if you need to, then everyone can see them.',
  },
  {
    key: 'relays',
    label: 'Relays',
    path: '/relays',
    staffOnly: true,
    help: 'Every relay team in the meet on one page: its four runners in running order with their bib numbers, its reserves and the meet team it runs for. Enter or change teams on the Entries tab.',
  },
  {
    key: 'results',
    label: 'Results',
    path: '/results',
    staffOnly: true,
    step: 7,
    help: 'Pick a race in the list and type each time or mark; every box saves by itself. A round with more than one heat has a summary at the top: everyone from all its heats, ranked by time or mark. The public sees them straight away as provisional. When everyone has a result, it needs approval: the organizer switches Checked on, officials press Approve. Then the results are official and lock.',
  },
  {
    key: 'statistics',
    label: 'Statistics',
    path: '/statistics',
    staffOnly: true,
    help: 'The meet in numbers, the medal table, the athlete points and the records. Medal table: gold, silver and bronze from every official final, counted per club (or per meet team, from the Teams tab), so the meet can crown its best team. Teams are ranked by golds, then silvers, then bronzes. Athlete points: each athlete gets points for their place in every final, added up over the meet. You choose the points. Turn each of the two on or off on its own. Records: the best marks each event is measured against, such as the meet record.',
  },
  {
    key: 'teams',
    label: 'Teams',
    path: '/teams',
    staffOnly: true,
    help: 'Your meet’s own teams, such as state or school teams, when athletes compete for something other than their club. Make the teams and put athletes in them. Athletes and coaches can also pick a team when they ask to enter; accepting them puts them in it. Then let the standings count teams on the Statistics tab.',
  },
  {
    key: 'news',
    label: 'News',
    path: '/news',
    staffOnly: true,
    help: 'Short messages for everyone following the meet, such as a changed start time, the weather or where to collect bibs. They show on the News tab of the competition page, newest first.',
  },
  {
    key: 'timing',
    label: 'Timing',
    path: '/timing',
    staffOnly: true,
    unfinished: true,
    help: 'For meets with a finish-line camera. This part is still being built: you can try sending start lists to the timing computer and reading its results files back, but do not rely on it at a real meet yet. Enter results on the Results tab instead.',
  },
  {
    key: 'access',
    label: 'Access',
    path: '/access',
    staffOnly: true,
    lookHelp: 'The people who help run this meet, and the events each of them is there for. Only the organizer invites, changes or removes them.',
    help: 'Choose who helps run this meet. Invite people by link as a meet manager, referee, chief judge or call room referee. A referee is for track or field, a chief judge for track, jump or throw, and there for every event or only the ones you pick: they check athletes in and type results. When races are timed electronically (a setting in Details), track officials only see the times. A result needs two approvals: a first one, then the final one from a referee.',
  },
] as const

export type CompetitionTab = (typeof TABS)[number]['key']

/**
 * Sections of one competition, marked like the phone header: a sprint-blue bar under the current one. One row that
 * scrolls sideways on phones, brought to the current tab when the page opens. Below it, on every screen size, the
 * section's own title and what it is for, since the competition's name is the page's main heading.
 */
export function CompetitionTabs({ id, current, staff, manage }: { id: string; current: CompetitionTab; staff: boolean; manage: boolean }) {
  // Entries hold athletes' personal details, so only the meet's staff (managers, officials) see those tabs.
  const row = useRef<HTMLUListElement>(null)
  useEffect(() => {
    centerCurrent(row.current)
  }, [current])
  const lesson = useLesson(current) && manage
  const tabs = TABS.filter((tab) => staff || !('staffOnly' in tab))
  const here = TABS.find((t) => t.key === current)
  const next = here && 'step' in here ? tabs.find((t) => 'step' in t && t.step === here.step + 1) : undefined
  return (
    <>
      <nav aria-label="Competition sections" className="mt-6 border-b border-border lg:hidden print:hidden">
        <ul ref={row} className="-mb-px flex gap-x-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const active = tab.key === current
            return (
              <li key={tab.key}>
                <Link
                  href={`/competitions/${id}${tab.path}`}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex items-center whitespace-nowrap px-2.5 py-2.5 text-[16px] font-semibold transition-colors sm:px-3 sm:py-3',
                    active ? 'text-night' : 'text-muted-foreground hover:text-night',
                  )}
                >
                  {tab.label}
                  <span
                    aria-hidden="true"
                    className={cn('absolute inset-x-2.5 bottom-0 h-[3px] bg-sprint sm:inset-x-3', active ? 'opacity-100' : 'opacity-0')}
                  />
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
      {here && 'help' in here && (
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 border-b border-border pb-5 lg:mt-8 print:hidden">
          <div className="max-w-[64ch]">
            <h2 className="flex flex-wrap items-baseline gap-x-3 text-[26px] font-extrabold italic leading-tight text-night">
              {'title' in here ? here.title : here.label}
              {'unfinished' in here ? (
                <span className="rounded-full border border-border bg-line px-2.5 py-0.5 font-display text-[15px] font-semibold not-italic text-night">
                  Being built
                </span>
              ) : (
                (!('step' in here) || 'optional' in here) && (
                  <span className="font-display text-[16px] font-semibold not-italic text-muted-foreground">Optional</span>
                )
              )}
            </h2>
            <p className="mt-1.5 text-[16px] leading-relaxed text-muted-foreground">{!manage && 'lookHelp' in here ? here.lookHelp : here.help}</p>
          </div>
          {next && !lesson && (
            <Link
              href={`/competitions/${id}${next.path}`}
              className="crumb inline-flex items-center gap-1 text-[15px] font-semibold text-sprint-deep underline-offset-4 hover:underline"
            >
              Next: {'title' in next ? next.title : next.label}
              <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2} />
            </Link>
          )}
        </div>
      )}
      {manage && <BeginnerGuide id={id} current={current} />}
    </>
  )
}
