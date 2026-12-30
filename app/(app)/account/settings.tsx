import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { SupportLink } from '@/components/site/support-link'
import { FormMessage } from '@/components/ui/field'
import { LANGUAGES } from '@/lib/languages'
import type { Database } from '@/lib/supabase/database.types'
import { PasswordForm } from './password-form'
import { SettingsNav } from './settings-nav'
import { sectionOf } from './sections'
import { YourDetails } from './your-details'

/**
 * Profile and settings, the same for organizers (/account) and athletes (/profile). Display, language, linked accounts,
 * two-factor and What's new are shown on purpose before they exist (client's request): each says it is coming later.
 */
export function Settings({
  supabase,
  user,
  base,
  params,
  children,
}: {
  supabase: SupabaseClient<Database>
  user: User
  base: '/account' | '/profile'
  params: Record<string, string | string[] | undefined>
  /** Extra blocks under the profile. */
  children?: ReactNode
}) {
  const section = sectionOf(params.section)
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
      <PageHeading title="Profile and settings">Signed in as {user.email}</PageHeading>
      {params.notice === 'password-updated' && (
        <div className="mt-6">
          <FormMessage tone="success">Your password has been changed.</FormMessage>
        </div>
      )}
      <div className="mt-6 lg:mt-10 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
        <SettingsNav base={base} current={section} />
        <div className="mt-8 min-w-0 lg:mt-0">
          {section === 'profile' && (
            <>
              <YourDetails supabase={supabase} userId={user.id} email={user.email ?? ''} />
              {children}
            </>
          )}
          {section === 'display' && <Display />}
          {section === 'password' && <Password user={user} />}
          {section === 'sign-in' && <SignInOptions user={user} />}
          {section === 'two-factor' && (
            <Section title="Two-factor sign-in" later>
              <p>
                A second step when you sign in: after your password, you type a code from your phone. Someone who learns your
                password still can’t get in.
              </p>
              <p className="mt-3 text-muted-foreground">You can’t turn it on yet. Until then, use a password you don’t use anywhere else.</p>
            </Section>
          )}
          {section === 'whats-new' && (
            <Section title="What’s new" later>
              <p>New features and changes on EdgeTime will be listed here.</p>
            </Section>
          )}
        </div>
      </div>
    </main>
  )
}

function Section({ title, later = false, children }: { title: string; later?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby="section-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-sprint pb-2">
        <h2 id="section-title" className="text-[22px] font-bold italic">
          {title}
        </h2>
        {later && <Later />}
      </div>
      <div className="mt-6 max-w-lg">{children}</div>
    </section>
  )
}

const Later = () => <span className="rounded-md bg-amber/20 px-2.5 py-1 text-sm font-semibold text-night">Coming later</span>

function Display() {
  return (
    <Section title="Display and language" later>
      <p className="text-muted-foreground">This is how EdgeTime looks today. You can’t change it yet.</p>
      <Choices legend="Language" name="language" options={LANGUAGES.map((l) => l.label)} />
      <Choices legend="Date format" name="date" options={['28 Dec 2026', '28/12/2026', '12/28/2026', '2026-12-28']} />
      <Choices legend="Time format" name="time" options={['24 hours (16:15)', '12 hours (4:15 PM)']} />
    </Section>
  )
}

/** Options that do not work yet; the first is what EdgeTime does today. */
function Choices({ legend, name, options }: { legend: string; name: string; options: string[] }) {
  return (
    <fieldset disabled className="mt-7">
      <legend className="text-[15px] font-semibold text-night">{legend}</legend>
      <div className="mt-2 divide-y divide-border border-y border-border">
        {options.map((label, i) => (
          <label key={label} className={`flex min-h-11 items-center gap-3 py-2 ${i === 0 ? 'font-semibold text-night' : 'text-muted-foreground'}`}>
            <input type="radio" name={name} defaultChecked={i === 0} className="size-5 accent-sprint-deep" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const providers = (user: User) => new Set((user.identities ?? []).map((i) => i.provider))

function Password({ user }: { user: User }) {
  return (
    <Section title="Password">
      {providers(user).has('email') ? (
        <PasswordForm email={user.email ?? ''} />
      ) : (
        // Someone who only ever used Google has no current password to type; the emailed link proves it is them.
        <p>
          You sign in with Google. To set or change an EdgeTime password,{' '}
          <Link href="/forgot-password" className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
            send yourself a link
          </Link>
          .
        </p>
      )}
    </Section>
  )
}

function SignInOptions({ user }: { user: User }) {
  const has = providers(user)
  const rows = [
    ['Email and password', has.has('email')],
    ['Google', has.has('google')],
    ['Apple', has.has('apple')],
    ['Facebook', has.has('facebook')],
  ] as const
  return (
    <Section title="Sign-in options">
      <p className="text-muted-foreground">The ways you can sign in to this account.</p>
      <ul className="mt-5 divide-y divide-border border-y border-border">
        {rows.map(([label, on]) => (
          <li key={label} className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span className="font-semibold text-night">{label}</span>
            {on ? <span className="text-[15px] font-semibold text-sprint-deep">In use</span> : <Later />}
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[15px] text-muted-foreground">
        Trouble signing in? <SupportLink subject="Help with signing in to EdgeTime" />.
      </p>
    </Section>
  )
}
