'use client'

import {
  BadgeCheck,
  Building2,
  CalendarClock,
  CalendarPlus,
  CircleHelp,
  ClipboardList,
  ClipboardPen,
  Contact,
  ExternalLink,
  Flame,
  Gauge,
  Inbox,
  KeyRound,
  LayoutList,
  ListChecks,
  LogOut,
  Megaphone,
  Medal,
  Repeat,
  Rows3,
  ScrollText,
  UserPen,
  Shield,
  Search,
  SlidersHorizontal,
  Timer,
  Trophy,
  UserCheck,
  UserRound,
  Users,
  UsersRound,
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
  '/details': SlidersHorizontal,
  '/events': ListChecks,
  '/schedule': CalendarClock,
  '/registration': ClipboardPen,
  '/requests': Inbox,
  '/entries': ClipboardList,
  '/participants': Users,
  '/relays': Repeat,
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
 * at the top with its sections right under it; everything that spans competitions follows. Collapsed (desktop only),
 * it is a strip of icons whose names show on hover and stay readable to screen readers.
 */
export function ConsoleNav({
  data,
  onSearch,
  onNavigate,
  collapsed = false,
}: {
  data: ConsoleData
  onSearch: () => void
  onNavigate?: () => void
  collapsed?: boolean
}) {
  const pathname = usePathname()
  const here = competitionInPath(pathname)
  const currentId = here?.id ?? data.rememberedId
  const current = data.competitions.find((c) => c.id === currentId) ?? null
  const orgId = current?.organizationId ?? (data.organizations.length === 1 ? data.organizations[0]!.id : null)
  const clubs = data.organizations.filter((o) => o.clubWaiting !== null)
  const is = (href: string) => pathname === href
  const under = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const c = collapsed
  const pad = c ? 'px-2' : 'px-3'

  return (
    <div className="flex h-full flex-col">
      <div className={cn(pad, 'pt-4')}>
        <button
          type="button"
          onClick={onSearch}
          title={c ? 'Search (Ctrl K)' : undefined}
          className={cn(
            'flex w-full items-center rounded-md text-left text-[15px] text-white/70 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sprint',
            c ? 'h-11 justify-center hover:bg-white/[0.06]' : 'gap-3 border border-white/10 bg-white/[0.04] px-3 py-2 hover:border-white/25',
          )}
        >
          <Search aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.75} />
          <span className={c ? 'sr-only' : 'flex-1'}>Search</span>
          {!c && <kbd className="rounded border border-white/15 px-1.5 text-[12px] font-medium text-white/60">Ctrl K</kbd>}
        </button>
      </div>

      {!c && (
        <div className="px-3 pt-5">
          <CompetitionSwitcher competitions={data.competitions} current={current} section={here?.section ?? ''} onNavigate={onNavigate} />
        </div>
      )}

      {/* A slim, light scrollbar when the list is longer than the screen (client's request); the strip of icons has no room for one. */}
      <nav aria-label="Console" className={cn('flex-1 overflow-y-auto pb-6 [scrollbar-color:rgb(255_255_255/0.4)_transparent]', c ? '[scrollbar-width:none]' : '[scrollbar-width:thin]', pad)} onClick={onNavigate}>
        {current && (
          <ul aria-label={current.name} className={cn('grid gap-0.5', c ? 'mt-3 border-b border-white/10 pb-3' : 'ml-3 mt-2 border-l border-white/10 pl-2')}>
            {COMPETITION_SECTIONS.filter((s) => current.canManage || !('managersOnly' in s)).map((s) => {
              const href = `/competitions/${current.id}${s.path}`
              return <Item key={s.path} href={href} icon={SECTION_ICON[s.path]!} label={s.label} active={here?.id === current.id && here.section === s.path} collapsed={c} />
            })}
            <Item href={`/results/${current.id}`} icon={ExternalLink} label="Public results page" active={false} external collapsed={c} />
          </ul>
        )}

        <Group title="Competitions" collapsed={c}>
          <Item href="/competitions" icon={LayoutList} label="Browse" active={is('/competitions')} collapsed={c} />
          <Item href="/competitions/new" icon={CalendarPlus} label="Create" active={is('/competitions/new')} collapsed={c} />
        </Group>

        <Group title="Overview" collapsed={c}>
          {orgId && <Item href={`/organizations/${orgId}/athletes`} icon={Contact} label="Athletes and clubs" active={under(`/organizations/${orgId}/athletes`)} collapsed={c} />}
          {clubs.map((o) => (
            <Item
              key={`members-${o.id}`}
              href={`/organizations/${o.id}/members`}
              icon={UsersRound}
              label={clubs.length > 1 ? `Members of ${o.name}` : 'Club members'}
              active={is(`/organizations/${o.id}/members`)}
              count={o.clubWaiting ?? 0}
              countLabel="waiting"
              collapsed={c}
            />
          ))}
          {data.organizations.slice(0, ORG_LIMIT).map((o) => (
            <Item key={o.id} href={`/organizations/${o.id}`} icon={Building2} label={o.name} active={is(`/organizations/${o.id}`)} collapsed={c} />
          ))}
          {!c && data.organizations.length > ORG_LIMIT && (
            <li className="px-3 py-1.5 text-[14px] text-white/60">
              and {data.organizations.length - ORG_LIMIT} more on your account
            </li>
          )}
          <Item href="/organizations/new" icon={Building2} label="Register an organization" active={is('/organizations/new')} quiet collapsed={c} />
        </Group>

        {data.isPlatformAdmin && (
          <Group title="Administration" collapsed={c}>
            <Item href="/admin" icon={BadgeCheck} label="Verify organizations" active={is('/admin')} count={data.pendingVerifications} countLabel="waiting" collapsed={c} />
            <Item href="/admin/roles" icon={KeyRound} label="Roles" active={under('/admin/roles')} collapsed={c} />
            <Item href="/admin/athletes" icon={UserPen} label="Correct details" active={under('/admin/athletes')} collapsed={c} />
            <Item href="/admin/audit" icon={ScrollText} label="Audit log" active={under('/admin/audit')} collapsed={c} />
          </Group>
        )}
      </nav>

      <div className={cn('border-t border-white/10 py-3', pad)}>
        <ul className="mb-0.5" onClick={onNavigate}>
          <Item href="/help" icon={CircleHelp} label="Help" active={is('/help')} collapsed={c} />
        </ul>
        <Link
          href="/account"
          onClick={onNavigate}
          aria-current={is('/account') ? 'page' : undefined}
          title={c ? `${data.name || 'Your account'} (${data.email})` : undefined}
          className={cn(
            'flex items-center rounded-md transition-colors hover:bg-white/[0.06]',
            c ? 'h-11 justify-center' : 'gap-3 px-3 py-2',
            is('/account') && 'bg-white/[0.08]',
          )}
        >
          <UserRound aria-hidden="true" className="size-5 shrink-0 text-white/70" strokeWidth={1.75} />
          <span className={c ? 'sr-only' : 'min-w-0'}>
            <span className="block truncate text-[15px] font-semibold text-white">{data.name || 'Your account'}</span>
            <span className="block truncate text-[13px] text-white/60">{data.email}</span>
          </span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            title={c ? 'Sign out' : undefined}
            className={cn(
              'mt-0.5 flex w-full items-center rounded-md text-[15px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white',
              c ? 'h-11 justify-center' : 'gap-3 px-3 py-2',
            )}
          >
            <LogOut aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
            <span className={c ? 'sr-only' : undefined}>Sign out</span>
          </button>
        </form>
      </div>
    </div>
  )
}

function Group({ title, collapsed, children }: { title: string; collapsed: boolean; children: React.ReactNode }) {
  const id = `console-${title.toLowerCase()}`
  return (
    <div className={collapsed ? 'mt-3 border-b border-white/10 pb-3 last:border-b-0' : 'mt-6'}>
      <h2 id={id} className={collapsed ? 'sr-only' : 'px-3 pb-1.5 text-[13px] font-semibold text-white/50'}>
        {title}
      </h2>
      <ul aria-labelledby={id} className="grid grid-cols-1 gap-0.5">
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
  collapsed = false,
}: {
  href: string
  icon: LucideIcon
  label: string
  active: boolean
  quiet?: boolean
  external?: boolean
  count?: number
  countLabel?: string
  collapsed?: boolean
}) {
  const className = cn(
    'relative flex items-center rounded-md text-[15px] transition-colors',
    collapsed ? 'h-11 justify-center' : 'min-h-9 gap-3 px-3 py-1.5',
    active ? 'bg-white/[0.09] font-semibold text-white' : quiet ? 'font-medium text-sprint hover:bg-white/[0.06]' : 'font-medium text-white/75 hover:bg-white/[0.06] hover:text-white',
  )
  const body = (
    <>
      <span aria-hidden="true" className={cn('absolute inset-y-1.5 left-0 w-[3px] rounded-r-sm bg-sprint', active ? 'opacity-100' : 'opacity-0')} />
      <Icon aria-hidden="true" className={cn('size-[18px] shrink-0', active ? 'text-sprint' : 'text-white/55')} strokeWidth={1.75} />
      <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{label}</span>
      {count ? (
        <span
          className={
            collapsed
              ? 'absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-amber px-1 font-display text-[11px] font-bold leading-4 tabular-nums text-night'
              : 'font-display text-[15px] font-semibold tabular-nums text-amber'
          }
        >
          {count}
          <span className="sr-only"> {countLabel}</span>
        </span>
      ) : null}
    </>
  )
  return (
    <li>
      {external ? (
        <a href={href} target="_blank" rel="noopener" className={className} title={collapsed ? `${label} (opens in a new tab)` : undefined}>
          {body}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <Link href={href} aria-current={active ? 'page' : undefined} className={className} title={collapsed ? label : undefined}>
          {body}
        </Link>
      )}
    </li>
  )
}
