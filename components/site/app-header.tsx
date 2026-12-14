import Link from 'next/link'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Section = 'account' | 'admin' | 'organizations'

/**
 * Header for signed-in pages. The current section is marked with a short sprint-blue bar
 * under its name, like the lane line a runner is assigned to.
 */
export function AppHeader({ current, isPlatformAdmin }: { current?: Section; isPlatformAdmin: boolean }) {
  const links: { href: string; label: string; section: Section }[] = [
    { href: '/account', label: 'Your account', section: 'account' },
    ...(isPlatformAdmin ? [{ href: '/admin', label: 'Admin', section: 'admin' as const }] : []),
  ]

  return (
    <header className="border-b border-border bg-line">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-5 pt-4 sm:flex-nowrap sm:px-8 sm:pt-0">
        <div className="sm:py-4">
          <Wordmark />
        </div>
        <nav aria-label="Main" className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:mx-0 sm:w-auto sm:self-stretch">
          {links.map((link) => {
            const active = link.section === current
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center px-3 py-3 text-[16px] font-semibold transition-colors',
                  active ? 'text-night' : 'text-muted-foreground hover:text-night',
                )}
              >
                {link.label}
                <span
                  aria-hidden="true"
                  className={cn('absolute inset-x-3 bottom-0 h-[3px] bg-sprint', active ? 'opacity-100' : 'opacity-0')}
                />
              </Link>
            )
          })}
        </nav>
        <form action={signOut} className="ml-auto sm:py-4">
          <Button type="submit" variant="outline" size="sm">
            Sign out
          </Button>
        </form>
      </div>
    </header>
  )
}
