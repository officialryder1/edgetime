'use client'

import {
  BadgeCheck,
  Building2,
  CalendarClock,
  CalendarPlus,
  ClipboardList,
  Contact,
  ExternalLink,
  Flame,
  Gauge,
  KeyRound,
  LayoutList,
  ListChecks,
  LogOut,
  Megaphone,
  Medal,
  Rows3,
  ScrollText,
  Shield,
  Search,
  Timer,
  Trophy,
  UserCheck,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from '@/app/(auth)/actions'
import { CompetitionSwitcher } from '@/components/console/competition-switcher'
import { COMPETITION_SECTIONS, competitionInPath, type ConsoleData } from '@/components/console/console-data'
import { cn } from '@/lib/utils'

const SECTION_ICON: Record<string, LucideIcon> = {
  '': Gauge,
  '/events': ListChecks,
  '/schedule': CalendarClock,
  '/entries': ClipboardList,
  '/participants': Users,
  '/check-in': UserCheck,
  '/start-lists': Rows3,
  '/results': Trophy,
  '/records': Flame,
  '/scoring': Medal,
  '/teams': Shield,
  '/news': Megaphone,
  '/timing': Timer,
  '/access': KeyRound,
}

const ORG_LIMIT = 5

/**
 * The console's navigation, shared by the desktop sidebar and the phone menu. The competition being worked on sits
 * at the top with its sections right under it; everything that spans competitions follows.
 */
export function ConsoleNav({ data, onSearch, onNavigate }: { data: ConsoleData; onSearch: () => void; onNavigate?: () => void }) {
  const pathname = usePathname()
  const here = competitionInPath(pathname)
  const currentId = here?.id ?? data.rememberedId
  const current = data.competitions.find((c) => c.id === currentId) ?? null
  const orgId = current?.organizationId ?? (data.organizations.length === 1 ? data.organizations[0]!.id : null)
  const is = (href: string) => pathname === href
  const under = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  return (
    <div className="flex h-full flex-col">
      <div className="px-3 pt-4">
        <button
          type="button"
          onClick={onSearch}
          className="flex w-full items-center gap-3 rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-[15px] text-white/70 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint"
        >
          <Search aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.75} />
          <span className="flex-1">Search</span>
          <kbd className="rounded border border-white/15 px-1.5 text-[12px] font-medium text-white/60">Ctrl K</kbd>
        </button>
      </div>

      <div className="px-3 pt-5">
        <CompetitionSwitcher competitions={data.competitions} current={current} section={here?.section ?? ''} onNavigate={onNavigate} />
      </div>

      <nav aria-label="Console" className="flex-1 overflow-y-auto px-3 pb-6" onClick={onNavigate}>
        {current && (
          <ul aria-label={current.name} className="mt-2 grid gap-0.5 border-l border-white/10 pl-2 ml-3">
            {COMPETITION_SECTIONS.filter((s) => current.canManage || !('managersOnly' in s)).map((s) => {
              const href = `/competitions/${current.id}${s.path}`
              return <Item key={s.path} href={href} icon={SECTION_ICON[s.path]!} label={s.label} active={here?.id === current.id && here.section === s.path} />
            })}
            <Item href={`/results/${current.id}`} icon={ExternalLink} label="Public results page" active={false} external />
          </ul>
        )}

        <Group title="Competitions">
          <Item href="/competitions" icon={LayoutList} label="Browse" active={is('/competitions')} />
          <Item href="/competitions/new" icon={CalendarPlus} label="Create" active={is('/competitions/new')} />
        </Group>

        <Group title="Overview">
          {orgId && <Item href={`/organizations/${orgId}/athletes`} icon={Contact} label="Athletes and clubs" active={under(`/organizations/${orgId}/athletes`)} />}
          {data.organizations.slice(0, ORG_LIMIT).map((o) => (
            <Item key={o.id} href={`/organizations/${o.id}`} icon={Building2} label={o.name} active={is(`/organizations/${o.id}`)} />
          ))}
          {data.organizations.length > ORG_LIMIT && (
            <li className="px-3 py-1.5 text-[14px] text-white/60">
              and {data.organizations.length - ORG_LIMIT} more on your account
            </li>
          )}
          <Item href="/organizations/new" icon={Building2} label="Register an organization" active={is('/organizations/new')} quiet />
        </Group>

        {data.isPlatformAdmin && (
          <Group title="Administration">
            <Item href="/admin" icon={BadgeCheck} label="Verify organizations" active={is('/admin')} count={data.pendingVerifications} countLabel="waiting" />
            <Item href="/admin/roles" icon={KeyRound} label="Roles" active={under('/admin/roles')} />
            <Item href="/admin/audit" icon={ScrollText} label="Audit log" active={under('/admin/audit')} />
          </Group>
        )}
      </nav>

      <div className="border-t border-white/10 px-3 py-3">
        <Link
          href="/account"
          onClick={onNavigate}
          aria-current={is('/account') ? 'page' : undefined}
          className={cn('flex items-center gap-3 rounded-md px-3 py-2 transition-colors hover:bg-white/[0.06]', is('/account') && 'bg-white/[0.08]')}
        >
          <UserRound aria-hidden="true" className="size-5 shrink-0 text-white/70" strokeWidth={1.75} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-white">{data.name || 'Your account'}</span>
            <span className="block truncate text-[13px] text-white/60">{data.email}</span>
          </span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="mt-0.5 flex w-full items-center gap-3 rounded-md px-3 py-2 text-[15px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <LogOut aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
            Sign out
          </button>
        </form>
      </div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `console-${title.toLowerCase()}`
  return (
    <div className="mt-6">
      <h2 id={id} className="px-3 pb-1.5 text-[13px] font-semibold text-white/50">
        {title}
      </h2>
      <ul aria-labelledby={id} className="grid gap-0.5">
        {children}
      </ul>
    </div>
  )
}

function Item({
  href,
  icon: Icon,
  label,
  active,
  quiet = false,
  external = false,
  count,
  countLabel,
}: {
  href: string
  icon: LucideIcon
  label: string
  active: boolean
  quiet?: boolean
  external?: boolean
  count?: number
  countLabel?: string
}) {
  const className = cn(
    'relative flex min-h-9 items-center gap-3 rounded-md px-3 py-1.5 text-[15px] transition-colors',
    active ? 'bg-white/[0.09] font-semibold text-white' : quiet ? 'font-medium text-sprint hover:bg-white/[0.06]' : 'font-medium text-white/75 hover:bg-white/[0.06] hover:text-white',
  )
  const body = (
    <>
      <span aria-hidden="true" className={cn('absolute inset-y-1.5 left-0 w-[3px] rounded-r-sm bg-sprint', active ? 'opacity-100' : 'opacity-0')} />
      <Icon aria-hidden="true" className={cn('size-[18px] shrink-0', active ? 'text-sprint' : 'text-white/55')} strokeWidth={1.75} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count ? (
        <span className="font-display text-[15px] font-semibold tabular-nums text-amber">
          {count}
          <span className="sr-only"> {countLabel}</span>
        </span>
      ) : null}
    </>
  )
  return (
    <li>
      {external ? (
        <a href={href} target="_blank" rel="noopener" className={className}>
          {body}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <Link href={href} aria-current={active ? 'page' : undefined} className={className}>
          {body}
        </Link>
      )}
    </li>
  )
}
