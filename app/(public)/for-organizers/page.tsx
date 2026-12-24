import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { REGISTER_HREF } from '@/components/site/public-header'
import { SiteFooter } from '@/components/site/site-footer'
import { Button } from '@/components/ui/button'
import { supportHref } from '@/lib/support'

export const metadata: Metadata = {
  title: 'For organizers — EdgeTime',
  description: 'Run an athletics meet on EdgeTime: entries, start lists, results and live public pages in one place.',
}

const STEPS = [
  { title: 'Open entries', text: 'Publish your meet with its events, age groups and deadline. Athletes, clubs and schools enter online.' },
  { title: 'Publish start lists', text: 'Heats and lanes are seeded from entry marks. Adjust anything before you share them.' },
  { title: 'Enter results', text: 'Officials enter times and marks from a phone or laptop as each race finishes.' },
  { title: 'Check, then make official', text: 'The public sees provisional results straight away. They become official once your officials approve them.' },
]

const QUESTIONS = [
  {
    q: 'Do we need timing equipment?',
    a: 'No. Officials can enter times and marks by hand. Taking results straight from a camera timing system is being built.',
  },
  {
    q: 'Who can register an organization?',
    a: 'Federations, state sports councils, schools, universities, clubs and private meet organizers. Our team verifies each one before it can host public meets.',
  },
  {
    q: 'Is EdgeTime only for Nigeria?',
    a: 'It is built in Nigeria and launching here first. Country and time zone are set for each competition, so meets elsewhere work the same way.',
  },
  {
    q: 'How is athletes’ personal data handled?',
    a: 'We collect only what a meet needs and show the public even less, because many athletes are minors. We follow the Nigeria Data Protection Act 2023, and the local law wherever a meet takes place.',
  },
]

const H2 = 'text-[28px] font-extrabold italic leading-tight tracking-tight sm:text-[34px]'

export default function ForOrganizersPage() {
  return (
    <>
      <main className="flex-1">
        <section className="relative isolate overflow-hidden bg-night text-line">
          <Image src="/hero-track.jpg" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[center_35%]" />
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/90 to-night/55" />
          <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-20">
            <h1 className="max-w-[16ch] text-[40px] font-extrabold italic leading-[1] tracking-tight sm:text-[56px]">Run your meet on EdgeTime</h1>
            <p className="mt-4 max-w-[46ch] text-lg text-line/85">Entries, start lists, results and live public pages for athletics meets, in one place.</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild size="lg" variant="inverse">
                <Link href={REGISTER_HREF}>Register your organization</Link>
              </Button>
              <a href={supportHref('EdgeTime for our meet')} className="py-2 font-medium text-line underline-offset-4 hover:underline">
                Email us
              </a>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
          <h2 className={H2}>How a meet runs</h2>
          <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-sprint-deep font-display text-[22px] font-bold leading-none text-line">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-[21px] font-bold italic leading-tight text-night">{s.title}</h3>
                  <p className="mt-1.5 text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 sm:pb-20">
          <h2 className={H2}>Questions organizers ask</h2>
          <div className="mt-6 border-b border-border">
            {QUESTIONS.map((item) => (
              <details key={item.q} className="group border-t border-border">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-4 text-[19px] font-bold italic text-night [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden="true" className="font-display text-[24px] font-semibold not-italic leading-none text-sprint-deep transition-transform group-open:rotate-45 motion-reduce:transition-none">
                    +
                  </span>
                </summary>
                <p className="max-w-[62ch] pb-5 text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
