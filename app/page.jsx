import { Button } from '@/components/ui/button'

const ACCESS_MAILTO = 'mailto:premauxedgetime@gmail.com?subject=Early%20access%20-%20EdgeTime'

// Sample heat with fictional athletes, shown in finishing order.
const RESULTS = [
  { lane: 4, name: 'Chidi Okafor', team: 'Lagos', time: '10.21' },
  { lane: 5, name: 'Tunde Bello', team: 'Oyo', time: '10.27' },
  { lane: 3, name: 'Emeka Nwosu', team: 'Anambra', time: '10.34' },
  { lane: 6, name: 'Musa Garba', team: 'Kano', time: '10.38' },
  { lane: 7, name: 'Daniel Etim', team: 'Akwa Ibom', time: '10.45' },
  { lane: 2, name: 'Ifeanyi Obi', team: 'Enugu', time: '10.52' },
  { lane: 8, name: 'Samuel Ade', team: 'Ogun', time: '10.61' },
  { lane: 1, name: 'Yusuf Bala', team: 'FCT', time: '10.73' },
]

const STEPS = [
  { title: 'Open entries', text: 'Publish your meet with events, age groups and a deadline. Athletes and clubs enter online instead of on paper.' },
  { title: 'Collect fees in naira', text: 'Entry fees are paid when athletes register, so you start meet day knowing who has paid.' },
  { title: 'Publish start lists', text: 'Heats and lanes are seeded from entry marks. Adjust anything, then share the schedule and start lists in one step.' },
  { title: 'Post results live', text: 'Officials enter times and marks from a phone. Results appear for athletes and fans as each event finishes.' },
]

const AUDIENCES = [
  { title: 'Organizers', text: 'Federations, state sports councils, schools and clubs running anything from an inter-house meet to a national championship.' },
  { title: 'Athletes and coaches', text: 'Find meets, enter in minutes, and keep every result in one history you can share with selectors and scouts.' },
  { title: 'Fans and families', text: 'Follow start lists and results from anywhere, without waiting for someone to post a photo of the notice board.' },
]

const LOCAL = [
  { title: 'Paid in naira', text: 'Card, transfer and USSD through a Nigerian payment provider, with receipts for every entry.' },
  { title: 'Light on data', text: 'Pages are built to load quickly on mobile networks, and result entry keeps working when the signal drops.' },
  { title: 'Every state, every zone', text: 'Search meets by state, FCT or geopolitical zone, and see which state each athlete represents.' },
  { title: 'Careful with young athletes', text: 'Many of our athletes are minors. We collect only what a meet needs and follow the Nigeria Data Protection Act.' },
]

function ResultsBoard() {
  return (
    <figure className="rounded-lg bg-board p-5 text-line shadow-[0_24px_60px_-30px_rgba(22,32,27,.7)] sm:p-7">
      <figcaption className="flex flex-col gap-1 border-b sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 border-line/15 pb-4">
        <span className="font-display text-2xl font-semibold leading-none">Men's 100m final</span>
        <span className="text-sm text-line/60">Sample meet · wind +0.8</span>
      </figcaption>
      <table className="mt-3 w-full border-collapse text-left">
        <caption className="sr-only">Sample results, men's 100 metres final</caption>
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
                  style={{ '--place': i }}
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

export default function Home() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <a href="/" className="font-display text-2xl font-bold leading-none text-board">
          Edge<span className="text-tartan">Time</span>
        </a>
        <nav aria-label="Main" className="flex items-center gap-2 sm:gap-6">
          <a href="#how-it-works" className="hidden text-[15px] font-medium text-board/80 hover:text-board sm:inline">How it works</a>
          <a href="#for-nigeria" className="hidden text-[15px] font-medium text-board/80 hover:text-board sm:inline">Made for Nigeria</a>
          <Button asChild size="sm">
            <a href={ACCESS_MAILTO}>Request early access</a>
          </Button>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-14">
          <div>
            <h1 className="font-display text-[49px] font-bold leading-[0.95] tracking-[-0.01em] sm:text-[61px] lg:text-[76px]">
              Run the meet.
              <br />
              We'll keep the time.
            </h1>
            <p className="mt-6 max-w-[34ch] text-xl leading-relaxed text-muted-foreground">
              Entries, fees in naira, start lists and live results for athletics meets across Nigeria, in one place.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild size="lg">
                <a href={ACCESS_MAILTO}>Request early access</a>
              </Button>
              <a href="#how-it-works" className="font-medium text-infield underline-offset-4 hover:underline">
                See how a meet runs
              </a>
            </div>
          </div>
          <ResultsBoard />
        </section>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="./hero-track.jpg"
          alt="Sprinters crouched in their starting blocks on a red running track"
          className="h-[260px] w-full object-cover object-[center_35%] sm:h-[380px]"
        />

        <section id="how-it-works" className="bg-tartan text-line">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
            <h2 className="max-w-[20ch] font-display text-[39px] font-bold leading-none sm:text-[49px]">
              From entry to final result
            </h2>
            <ol className="mt-12 border-b-2 border-line/80">
              {STEPS.map((s, i) => (
                <li key={s.title} className="grid gap-2 border-t-2 border-line/80 py-6 sm:grid-cols-[5rem_16rem_1fr] sm:gap-6">
                  <span className="font-display text-[39px] font-bold leading-none tabular-nums" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 className="font-display text-[25px] font-semibold leading-tight">{s.title}</h3>
                  <p className="max-w-[60ch] text-line/90">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <h2 className="font-display text-[39px] font-bold leading-none sm:text-[49px]">Who it's for</h2>
          <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
            {AUDIENCES.map((a) => (
              <div key={a.title} className="border-t-2 border-infield pt-5">
                <h3 className="font-display text-[25px] font-semibold leading-tight">{a.title}</h3>
                <p className="mt-2 text-muted-foreground">{a.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="for-nigeria" className="bg-line">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr] lg:py-24">
            <h2 className="font-display text-[39px] font-bold leading-none sm:text-[49px]">Made for Nigerian meets</h2>
            <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
              {LOCAL.map((l) => (
                <div key={l.title}>
                  <dt className="font-display text-[25px] font-semibold leading-tight text-infield">{l.title}</dt>
                  <dd className="mt-2 text-muted-foreground">{l.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="bg-board text-line">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-14 sm:px-8 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-[39px] font-bold leading-none">Hosting a meet next season?</h2>
              <p className="mt-3 max-w-[52ch] text-line/75">
                We're onboarding a small group of organizers first. Tell us about your meet and we'll set it up with you.
              </p>
            </div>
            <Button asChild size="lg" variant="inverse">
              <a href={ACCESS_MAILTO}>Request early access</a>
            </Button>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:px-8">
        <span>© {new Date().getFullYear()} EdgeTime</span>
        <a href={ACCESS_MAILTO} className="hover:text-board">premauxedgetime@gmail.com</a>
      </footer>
    </>
  )
}
