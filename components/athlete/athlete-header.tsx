'use client'

import { CalendarDays, ListOrdered, Medal, User, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

// Registering is part of the feed's job, so its pages keep Feed marked.
const LINKS = [
  { href: '/feed', label: 'Feed', icon: CalendarDays, under: ['/feed', '/register'] },
  { href: '/my-meets', label: 'My meets', icon: Medal, under: ['/my-meets'] },
  { href: '/my-athletes', label: 'My athletes', icon: Users, under: ['/my-athletes'] },
  { href: '/results', label: 'Results', icon: ListOrdered, under: ['/results'] },
  { href: '/profile', label: 'Profile', icon: User, under: ['/profile'] },
] as const

const isUnder = (path: string, roots: readonly string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`))

/**
 * Header for an athlete's or coach's own pages on the public site. From tablets up every link is in the header;
 * on phones the five places live in a tab bar at the thumb, and the header keeps only the wordmark and Sign out.
 */
export function AthleteHeader({ name, photo = null, console: consoleHref = null }: { name: string; photo?: string | null; console?: string | null }) {
  const path = usePathname()
  return (
    <>
      <header className="border-b border-border/70 bg-line">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-3.5 sm:px-8 md:py-4">
          <Wordmark />
          <nav aria-label="Your account" className="ml-auto hidden items-center gap-1 md:flex">
            {LINKS.map((l) => {
              const active = isUnder(path, l.under)
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative whitespace-nowrap rounded-md px-2.5 py-2 text-[15px] font-semibold hover:bg-ice',
                    l.href === '/profile' && 'flex max-w-[13rem] items-center gap-2',
                    active ? 'text-night' : 'text-night/75',
                  )}
                >
                  {l.href === '/profile' ? (
                    <>
                      {photo && <Avatar src={photo} name={name} className="-my-1 size-7" />}
                      <span className="truncate">{name || 'Your profile'}</span>
                    </>
                  ) : (
                    l.label
                  )}
                  <span aria-hidden="true" className={cn('absolute inset-x-2.5 -bottom-[15px] h-[3px] bg-sprint', active ? 'opacity-100' : 'opacity-0')} />
                </Link>
              )
            })}
          </nav>
          {consoleHref && (
            // Organizers who also coach: their way back to the console, which the athlete tabs do not cover.
            <a
              href={consoleHref}
              className="ml-auto whitespace-nowrap rounded-md px-2.5 py-2 text-[15px] font-semibold text-sprint-deep hover:bg-ice md:ml-1"
            >
              Console
            </a>
          )}
          <form action={signOut} className={cn(consoleHref ? 'ml-1' : 'ml-auto md:ml-2')}>
            <button type="submit" className="h-11 whitespace-nowrap rounded-md px-2.5 text-[15px] font-medium text-muted-foreground hover:bg-ice hover:text-night">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <nav
        aria-label="Your account"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-line pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {LINKS.map((l) => {
          const active = isUnder(path, l.under)
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? 'page' : undefined}
              className={cn('relative flex h-16 flex-col items-center justify-center gap-1 whitespace-nowrap text-[12px] min-[400px]:text-[13px]', active ? 'font-semibold text-sprint-deep' : 'font-medium text-muted-foreground')}
            >
              <span aria-hidden="true" className={cn('absolute inset-x-4 top-0 h-[3px] bg-sprint-deep', active ? 'opacity-100' : 'opacity-0')} />
              {l.href === '/profile' && photo ? (
                <Avatar src={photo} name={name} className="size-[22px]" />
              ) : (
                <l.icon aria-hidden="true" className="size-[22px]" strokeWidth={active ? 2.25 : 1.75} />
              )}
              {l.label}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
