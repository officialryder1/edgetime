'use client'

import { BadgeCheck, Building2, KeyRound, LogOut, Plus, ScrollText, UserRound, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from '@/app/(auth)/actions'
import { Wordmark } from '@/components/site/wordmark'
import { cn } from '@/lib/utils'

export type SidebarData = {
  name: string
  email: string
  organizations: { id: string; name: string }[]
  isPlatformAdmin: boolean
  pendingVerifications: number
}

const ORG_LIMIT = 6

/**
 * Desktop navigation for signed-in pages. The current page is marked the way a selected
 * option is everywhere else in EdgeTime: an ice tint and a sprint-blue bar on its left edge.
 */
export function AppSidebar({ data }: { data: SidebarData }) {
  const pathname = usePathname()
  const isActive = (href: string, exact = true) => (exact ? pathname === href : pathname.startsWith(href))
  const shown = data.organizations.slice(0, ORG_LIMIT)
  const hidden = data.organizations.length - shown.length

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-line lg:flex">
      <div className="px-6 pb-6 pt-6">
        <Wordmark />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
        <ul className="grid gap-0.5">
          <Item href="/account" icon={UserRound} label="Your account" active={isActive('/account')} />
        </ul>

        <Group title="Organizations">
          {shown.map((org) => (
            <Item
              key={org.id}
              href={`/organizations/${org.id}`}
              icon={Building2}
              label={org.name}
              active={isActive(`/organizations/${org.id}`)}
            />
          ))}
          {hidden > 0 && (
            <li className="px-3 py-1.5 text-[14px] text-muted-foreground">
              and {hidden} more on <Link href="/account" className="text-sprint-deep underline-offset-4 hover:underline">your account</Link>
            </li>
          )}
          <Item
            href="/organizations/new"
            icon={Plus}
            label="Register an organization"
            active={isActive('/organizations/new')}
            quiet
          />
        </Group>

        {data.isPlatformAdmin && (
          <Group title="Admin">
            <Item
              href="/admin"
              icon={BadgeCheck}
              label="Verify organizations"
              active={isActive('/admin')}
              count={data.pendingVerifications}
              countLabel="waiting"
            />
            <Item href="/admin/roles" icon={KeyRound} label="Roles" active={isActive('/admin/roles', false)} />
            <Item href="/admin/audit" icon={ScrollText} label="Audit log" active={isActive('/admin/audit', false)} />
          </Group>
        )}
      </nav>

      <div className="border-t border-border px-3 py-4">
        <div className="min-w-0 px-3">
          <p className="truncate text-[15px] font-semibold text-night">{data.name || 'Name not set'}</p>
          <p className="truncate text-[14px] text-muted-foreground">{data.email}</p>
        </div>
        <form action={signOut} className="mt-2">
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-[15px] font-medium text-muted-foreground transition-colors hover:bg-ice hover:text-night"
          >
            <LogOut aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
            Sign out
          </button>
        </form>
      </div>
    </aside>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `nav-${title.toLowerCase()}`
  return (
    <div className="mt-6">
      <h2 id={id} className="px-3 pb-1.5 text-[14px] font-semibold text-muted-foreground">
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
  count,
  countLabel,
}: {
  href: string
  icon: LucideIcon
  label: string
  active: boolean
  quiet?: boolean
  count?: number
  countLabel?: string
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'relative flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-[15px] transition-colors',
          active
            ? 'bg-ice font-semibold text-night'
            : quiet
              ? 'font-medium text-sprint-deep hover:bg-ice'
              : 'font-medium text-muted-foreground hover:bg-ice/60 hover:text-night',
        )}
      >
        <span
          aria-hidden="true"
          className={cn('absolute inset-y-1.5 left-0 w-[3px] rounded-r-sm bg-sprint-deep', active ? 'opacity-100' : 'opacity-0')}
        />
        <Icon aria-hidden="true" className={cn('size-5 shrink-0', active && 'text-sprint-deep')} strokeWidth={1.75} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count ? (
          <span className="font-display text-[15px] font-semibold tabular-nums text-sprint-deep">
            {count}
            <span className="sr-only"> {countLabel}</span>
          </span>
        ) : null}
      </Link>
    </li>
  )
}
