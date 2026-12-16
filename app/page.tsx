import { Banknote, BadgeCheck, Check, CircleDashed, ClipboardCheck, Clock, Landmark, MapPin, Medal, ScrollText, ShieldCheck, Smartphone, Users, type LucideIcon } from 'lucide-react'
import Image from 'next/image'
import type { CSSProperties } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Fixtures } from '@/components/site/fixtures'
import { Wordmark } from '@/components/site/wordmark'
import { REGISTER_HREF, SiteHeader } from '@/components/site/site-header'
import { loadFixtures } from '@/lib/fixtures'

// The competitions list is refreshed at most once a minute and shared by every visitor.
export const revalidate = 60

const CONTACT_EMAIL = 'premauxedgetime@gmail.com'
const CONTACT_MAILTO = `mailto:${CONTACT_EMAIL}?subject=EdgeTime%20for%20our%20meet`

// Sample heat with fictional athletes, shown in finishing order.
const RESULTS = [
  { lane: 4, name: 'Chidi Okafor', team: 'Lagos Striders', time: '10.21' },
  { lane: 5, name: 'Tunde Bello', team: 'Ibadan AC', time: '10.27' },
  { lane: 3, name: 'Emeka Nwosu', team: 'Enugu Rangers AC', time: '10.34' },
  { lane: 6, name: 'Musa Garba', team: 'Kano Pillars AC', time: '10.38' },
  { lane: 7, name: 'Daniel Etim', team: 'Uyo Sprint Club', time: '10.45' },
  { lane: 2, name: 'Ifeanyi Obi', team: 'Unattached', time: '10.52' },
  { lane: 8, name: 'Samuel Ade', team: 'Abeokuta AC', time: '10.61' },
  { lane: 1, name: 'Yusuf Bala', team: 'Abuja Flyers', time: '10.73' },
]

const STEPS = [
  { title: 'Open entries', text: 'Publish your meet with events, age groups and a deadline. Athletes, clubs and schools enter online instead of on paper.' },
  { title: 'Publish start lists', text: 'Heats and lanes are seeded from entry marks. Adjust anything, then share the schedule and start lists in one step.' },
  { title: 'Capture results', text: 'Times arrive from the timing system at the finish line, or officials enter times and marks from a phone.' },
  { title: 'Review, then publish', text: 'Officials check each heat before it becomes official. Fans see provisional results straight away, clearly marked.' },
]

// One result's path from the finish line to the board, for the timing section.
const JOURNEY = [
  { state: 'Received', at: '16:42:07', text: 'Time comes in from the finish line and is stored exactly as it arrived.' },
  { state: 'Matched', at: '16:42:07', text: 'Lane 4 is checked against the heat’s start list: Chidi Okafor.' },
  { state: 'Provisional', at: '16:42:08', text: 'On the public board straight away, labelled provisional.' },
  { state: 'Official', at: '16:44:31', text: 'A results official checks the heat and a second official approves it.' },
]

const AUDIENCES: { title: string; text: string; icon: LucideIcon }[] = [
  { icon: Landmark, title: 'Organizers', text: 'Federations, state sports councils, schools, universities and clubs, from an inter-house meet to a national championship.' },
  { icon: ClipboardCheck, title: 'Officials', text: 'Review results heat by heat on a phone or laptop, with conflicts flagged and every correction explained.' },
  { icon: Medal, title: 'Athletes and coaches', text: 'Find meets, enter in minutes, and keep every result in one history you can share with selectors and scouts.' },
  { icon: Users, title: 'Fans and families', text: 'Follow start lists and results from anywhere, without waiting for a photo of the notice board.' },
]

const MEET_DAY: { title: string; text: string; icon: LucideIcon }[] = [
  { icon: Smartphone, title: 'Light on data', text: 'Pages load quickly on mobile networks, so officials and fans are not left waiting on a weak signal.' },
  { icon: BadgeCheck, title: 'Verified organizers', text: 'The EdgeTime team checks every organization before it can host public meets, so athletes know who they are entering.' },
  { icon: ScrollText, title: 'Every change on the record', text: 'Who entered, approved or corrected a result, and when, is kept in a log that cannot be edited.' },
  { icon: ShieldCheck, title: 'Careful with young athletes', text: 'Many athletes are minors. We collect only what a meet needs and follow the data protection law where it takes place.' },
  { icon: MapPin, title: 'Search by region', text: 'Find meets by country, state or region, and see who each athlete represents.' },
  { icon: Banknote, title: 'Fees in local currency', text: 'Entry fees paid online in naira first, with a receipt for every entry. This arrives after results, in the last stage.' },
]

const ROADMAP: { stage: string; icon: LucideIcon; items: string[] }[] = [
  {
    stage: 'Open now',
    icon: Check,
    items: [
      'Organizations verified by our team, with staff invited by email',
      'Competitions, events, schedule, entries and bib numbers',
      'Start lists and seeding, results with two-person approval',
      'Live public results, provisional until approved',
    ],
  },
  {
    stage: 'Being built',
    icon: Clock,
    items: ['Importing results files from timing systems', 'Start lists and results as PDF and CSV'],
  },
  {
    stage: 'After that',
    icon: CircleDashed,
    items: ['Entry fees paid online', 'Records, rankings and notifications'],
  },
]

const QUESTIONS = [
  {
    q: 'Do we need timing equipment to use EdgeTime?',
    a: 'No. Officials can enter times and marks from a phone. If your venue has a camera timing system, EdgeTime is being built to take results from it directly, and the same review steps apply either way.',
  },
  {
    q: 'Who can register an organization?',
    a: 'Federations, state sports councils, schools and universities, clubs and private meet organizers. Create an account, register your organization, and our team verifies it before it can host public meets.',
  },
  {
    q: 'What happens if the internet drops at the venue?',
    a: 'EdgeTime is designed so results captured at the venue are held and sent in order once the connection returns, without duplicates. Nothing becomes official until an official approves it.',
  },
  {
    q: 'Is EdgeTime only for Nigeria?',
    a: 'It is built in Nigeria and launching here first. Country, currency and time zone are set for each competition, so meets elsewhere work the same way.',
  },
  {
    q: 'How is athletes’ personal data handled?',
    a: 'We collect only what a meet needs and show the public even less, which matters because many athletes are minors. We follow the Nigeria Data Protection Act 2023, and the local law wherever a meet takes place.',
  },
  {
    q: 'Can we start using it now?',
    a: 'Yes. Create an account and register your organization. Once we have verified it, you can set up competitions, take entries, publish start lists and post results. Email us about your meet and we will help you set it up.',
  },
]

function ResultsBoard() {
  return (
    <figure className="rounded-lg bg-night p-5 text-line shadow-[0_28px_60px_-30px_rgba(12,30,48,.75)] sm:p-7">
      <figcaption className="flex flex-col gap-1 border-b border-line/15 pb-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <span className="text-2xl font-bold italic leading-none">Men’s 100m final</span>
        <span className="text-sm text-line/60">Sample meet, wind +0.8</span>
      </figcaption>
      <table className="mt-3 w-full border-collapse text-left">
        <caption className="sr-only">Sample results, men’s 100 metres final</caption>
        <thead>
          <tr className="text-sm text-line/55">
            <th scope="col" className="py-2 pr-3 font-normal">Place</th>
            <th scope="col" className="py-2 pr-3 font-normal">Lane</th>
            <th scope="col" className="py-2 pr-3 font-normal">Athlete</th>
            <th scope="col" className="py-2 text-right font-normal">Time</th>
          </tr>
        </thead>
        <tbody>
          {RESULTS.map((r, i) => (
            <tr key={r.lane} className="border-t border-line/10">
              <td className="py-2 pr-3 font-display text-lg font-semibold tabular-nums">{i + 1}</td>
              <td className="py-2 pr-3 font-display text-lg tabular-nums text-line/60">{r.lane}</td>
              <td className="py-2 pr-3">
                <span className="block leading-tight">{r.name}</span>
                <span className="block text-sm text-line/55">{r.team}</span>
              </td>
              <td className="py-2 text-right">
                <span
                  className="board-time inline-block font-display text-2xl font-bold tabular-nums text-amber"
                  style={{ '--place': i } as CSSProperties}
                >
                  {r.time}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/** One result moving through the review states, drawn as a lane line with a mark at each state. */
function ResultJourney() {
  return (
    <figure className="rounded-lg border border-border bg-line p-5 sm:p-7">
      <figcaption className="flex items-baseline justify-between gap-4 border-b border-border pb-4">
        <span className="text-[20px] font-bold italic leading-tight text-night">Lane 4, men’s 100m final</span>
        <span className="font-display text-[28px] font-bold leading-none tabular-nums text-sprint-deep">10.21</span>
      </figcaption>
      <ol className="mt-5 grid gap-6 pl-8">
        {JOURNEY.map((j, i) => {
          const last = i === JOURNEY.length - 1
          return (
            <li
              key={j.state}
              className={`relative ${last ? '' : 'before:absolute before:-bottom-6 before:-left-[25px] before:top-5 before:w-[2px] before:bg-sprint/35'}`}
            >
              <span
                aria-hidden="true"
                className={`absolute -left-8 top-1 size-4 rounded-full border-2 ${last ? 'border-sprint-deep bg-sprint-deep' : 'border-sprint bg-line'}`}
              />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className={`text-[18px] font-bold italic ${last ? 'text-sprint-deep' : 'text-night'}`}>{j.state}</span>
                <span className="font-display text-[15px] font-semibold tabular-nums text-muted-foreground">{j.at}</span>
              </div>
              <p className="mt-1 text-[15px] text-muted-foreground">{j.text}</p>
            </li>
          )
        })}
      </ol>
      <p className="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">Sample result. Times shown in West Africa Time.</p>
    </figure>
  )
}

const H2 = 'text-[34px] font-extrabold italic leading-[1.02] tracking-tight sm:text-[44px]'
const H3 = 'text-[22px] font-bold italic leading-tight'

export default async function Home() {
  const now = new Date()
  const { onNow, upcoming, past } = await loadFixtures(now)
  return (
    <>
      <SiteHeader />

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-16">
          <div>
            <h1 className="text-[44px] font-extrabold italic leading-[0.98] tracking-tight sm:text-[56px] lg:text-[60px] xl:text-[64px]">
              Run the meet.
              <br />
              We’ll keep the time.
            </h1>
            <p className="mt-6 max-w-[36ch] text-xl leading-relaxed text-muted-foreground">
              Entries, start lists and results for athletics meets, from the finish line to the public board, in one place.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Button asChild size="lg">
                <Link href={REGISTER_HREF}>Register your organization</Link>
              </Button>
              <a href="#how-it-works" className="font-medium text-sprint-deep underline-offset-4 hover:underline">
                See how a meet runs
              </a>
            </div>
            <p className="mt-6 text-[15px] text-muted-foreground">
              Athlete, coach or official?{' '}
              <Link href="/sign-up" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                Create an account
              </Link>
              . Already have one?{' '}
              <Link href="/sign-in" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
                Sign in
              </Link>
              .
            </p>
          </div>
          <ResultsBoard />
        </section>

        <Fixtures onNow={onNow} upcoming={upcoming} past={past} now={now} />

        <section id="how-it-works" className="scroll-mt-4 bg-sprint-deep text-line">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
            <h2 className={`${H2} max-w-[20ch]`}>From entry to final result</h2>
            <ol className="mt-14 grid gap-10 lg:grid-cols-4 lg:gap-8">
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  className={`relative pl-14 lg:pl-0 lg:pt-14 ${
                    i < STEPS.length - 1
                      ? 'before:absolute before:-bottom-10 before:left-[19px] before:top-10 before:w-[2px] before:bg-line/40 lg:before:hidden lg:after:absolute lg:after:-right-8 lg:after:left-12 lg:after:top-[19px] lg:after:h-[2px] lg:after:bg-line/40'
                      : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-0 z-10 grid size-10 place-items-center rounded-full bg-line font-display text-[22px] font-bold leading-none tabular-nums text-sprint-deep"
                  >
                    {i + 1}
                  </span>
                  <h3 className={H3}>{s.title}</h3>
                  <p className="mt-2 max-w-[36ch] text-line/90">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="timing" className="scroll-mt-4">
          <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:py-24">
            <div>
              <h2 className={`${H2} max-w-[16ch] text-balance`}>Times nobody has to retype</h2>
              <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
                EdgeTime is being built to take results straight from the camera timing system at the finish line. Each time
                is matched to the athlete in that lane, shown to the public as provisional, and becomes official only once
                your officials have checked it.
              </p>
              <ul className="mt-8 grid gap-5 border-t-2 border-sprint pt-6">
                <li>
                  <h3 className="text-[19px] font-bold italic">Nothing is approved automatically</h3>
                  <p className="mt-1 text-muted-foreground">
                    Anything that does not add up, such as two times for one lane, goes to the officials first.
                  </p>
                </li>
                <li>
                  <h3 className="text-[19px] font-bold italic">Two officials by default</h3>
                  <p className="mt-1 text-muted-foreground">
                    One checks the heat and another approves it. Organizers can turn this off for smaller meets.
                  </p>
                </li>
                <li>
                  <h3 className="text-[19px] font-bold italic">Corrections stay visible</h3>
                  <p className="mt-1 text-muted-foreground">
                    Changing an official result needs a written reason and a fresh approval, and the result is marked corrected.
                  </p>
                </li>
              </ul>
            </div>
            <ResultJourney />
          </div>
        </section>

        <section className="bg-ice/60">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
            <h2 className={H2}>Who it’s for</h2>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {AUDIENCES.map((a) => (
                <div key={a.title} className="rounded-xl border border-border bg-line p-6">
                  <span className="grid size-11 place-items-center rounded-lg bg-ice text-sprint-deep">
                    <a.icon aria-hidden="true" className="size-6" strokeWidth={1.75} />
                  </span>
                  <h3 className={`${H3} mt-4`}>{a.title}</h3>
                  <p className="mt-2 text-muted-foreground">{a.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="meet-day" className="scroll-mt-4">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr] lg:py-24">
            <h2 className={`${H2} max-w-[12ch]`}>Built for real meet days</h2>
            <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
              {MEET_DAY.map((l) => (
                <div key={l.title}>
                  <dt className={`${H3} flex items-center gap-3 text-sprint-deep`}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ice">
                      <l.icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
                    </span>
                    {l.title}
                  </dt>
                  <dd className="mt-3 text-muted-foreground">{l.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-y border-border bg-line">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
            <h2 className={H2}>Where EdgeTime is today</h2>
            <p className="mt-4 max-w-[56ch] text-muted-foreground">
              We are building in stages and opening each one as it is ready. Here is what you can use now and what comes next.
            </p>
            <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-6">
              {ROADMAP.map((r, i) => (
                <li key={r.stage} className={`border-t-[3px] pt-5 ${i === 0 ? 'border-sprint-deep' : 'border-border'}`}>
                  <h3 className={`${H3} flex items-center gap-2 ${i === 0 ? 'text-sprint-deep' : 'text-night'}`}>
                    <r.icon aria-hidden="true" className="size-5" strokeWidth={2} />
                    {r.stage}
                  </h3>
                  <ul className="mt-3 grid gap-2.5">
                    {r.items.map((item) => (
                      <li key={item} className="flex gap-2.5 text-muted-foreground">
                        <span aria-hidden="true" className={`mt-[0.7em] h-[2px] w-3 shrink-0 ${i === 0 ? 'bg-sprint-deep' : 'bg-border'}`} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="questions" className="scroll-mt-4">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr] lg:py-24">
            <h2 className={H2}>Questions organizers ask</h2>
            <div className="border-b border-border">
              {QUESTIONS.map((item) => (
                <details key={item.q} className="group border-t border-border">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[19px] font-bold italic text-night [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span
                      aria-hidden="true"
                      className="mt-1 font-display text-[24px] font-semibold not-italic leading-none text-sprint-deep transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="max-w-[62ch] pb-6 text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="relative isolate overflow-hidden bg-night text-line">
          <Image src="/hero-track.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover object-[center_35%]" />
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/90 to-night/55" />
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center lg:py-28">
            <div>
              <h2 className={`${H2} max-w-[16ch] text-balance`}>Hosting a meet next season?</h2>
              <p className="mt-4 max-w-[48ch] text-lg text-line/80">
                Register your organization now, or tell us about your meet and we’ll set it up with you.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild size="lg" variant="inverse">
                <Link href={REGISTER_HREF}>Register your organization</Link>
              </Button>
              <a href={CONTACT_MAILTO} className="font-medium text-line underline-offset-4 hover:underline">
                Email us
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 text-[15px] sm:px-8 md:grid-cols-[1fr_auto]">
          <div>
            <Wordmark />
            <p className="mt-4 max-w-[36ch] text-muted-foreground">Entries, start lists and live results for athletics meets.</p>
          </div>
          <nav aria-label="Footer" className="grid content-start text-muted-foreground sm:grid-cols-2 sm:gap-x-12">
            <Link href="/results" className="py-2.5 hover:text-night">Results</Link>
            <Link href="/sign-in" className="py-2.5 hover:text-night">Sign in</Link>
            <Link href="/sign-up" className="py-2.5 hover:text-night">Create an account</Link>
            <Link href={REGISTER_HREF} className="py-2.5 hover:text-night">Register your organization</Link>
            <a href={CONTACT_MAILTO} className="py-2.5 hover:text-night sm:col-span-2">{CONTACT_EMAIL}</a>
          </nav>
        </div>
        <p className="border-t border-border py-5 text-center text-[14px] text-muted-foreground">© {new Date().getFullYear()} EdgeTime</p>
      </footer>
    </>
  )
}
