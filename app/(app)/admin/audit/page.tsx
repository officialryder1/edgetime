import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { AUDIT_FILTERS, changedFields, describe, recordFields, referencedIds, type AuditRow, type Lookup } from '@/lib/audit'
import { formatDay, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 50

export default async function AuditLogPage({ searchParams }: PageProps<'/admin/audit'>) {
  const { supabase } = await requirePlatformAdmin('/admin/audit')
  const params = await searchParams
  const filter = AUDIT_FILTERS.find((f) => f.value === params.type) ?? AUDIT_FILTERS[0]
  const before = typeof params.before === 'string' && /^\d{1,18}$/.test(params.before) ? Number(params.before) : null

  let query = supabase
    .from('audit_log')
    .select('id, occurred_at, actor_id, action, table_name, row_id, old_data, new_data')
    .order('id', { ascending: false })
    .limit(PAGE_SIZE + 1)
  if (filter.table) query = query.eq('table_name', filter.table)
  if (before) query = query.lt('id', before)
  const { data } = await query

  const rows: AuditRow[] = (data ?? []).slice(0, PAGE_SIZE)
  const hasOlder = (data?.length ?? 0) > PAGE_SIZE

  // Names for everyone and everything the entries mention.
  const ids = referencedIds(rows)
  const [{ data: people }, { data: emails }, { data: orgs }] = await Promise.all([
    ids.people.length ? supabase.from('profiles').select('id, full_name').in('id', ids.people) : Promise.resolve({ data: [] }),
    ids.people.length ? supabase.rpc('admin_user_emails', { p_ids: ids.people }) : Promise.resolve({ data: [] }),
    ids.orgs.length ? supabase.from('organizations').select('id, name').in('id', ids.orgs) : Promise.resolve({ data: [] }),
  ])
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.full_name]))
  const emailOf = new Map((emails ?? []).map((e) => [e.id, e.email]))
  const orgOf = new Map((orgs ?? []).map((o) => [o.id, o.name]))
  const look: Lookup = {
    person: (id: string | null | undefined) =>
      (id && (nameOf.get(id) || emailOf.get(id))) || (id ? 'a deleted account' : 'someone'),
    org: (id: string | null | undefined) => (id && orgOf.get(id)) || 'a deleted organization',
  }

  // Group by calendar day (West Africa Time), newest first.
  const days: { day: string; rows: AuditRow[] }[] = []
  for (const row of rows) {
    const day = formatDay(row.occurred_at)
    if (days.at(-1)?.day !== day) days.push({ day, rows: [] })
    days.at(-1)!.rows.push(row)
  }

  const href = (next: { type?: string; before?: number | null }) => {
    const q = new URLSearchParams()
    if (next.type) q.set('type', next.type)
    if (next.before) q.set('before', String(next.before))
    const s = q.toString()
    return s ? `/admin/audit?${s}` : '/admin/audit'
  }

  return (
    <div className="grid gap-8">
      <PageHeading title="Audit log">
        Every change to accounts, organizations, roles and invitations, with who made it. Entries cannot be edited or deleted.
      </PageHeading>

      <nav aria-label="Show" className="flex flex-wrap gap-2">
        {AUDIT_FILTERS.map((f) => {
          const active = f.value === filter.value
          return (
            <Link
              key={f.value}
              href={href({ type: f.value })}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'rounded-md border px-3 py-1.5 text-[15px] font-semibold transition-colors',
                active ? 'border-night bg-night text-line' : 'border-input text-night hover:bg-ice',
              )}
            >
              {f.label}
            </Link>
          )
        })}
      </nav>

      {rows.length === 0 ? (
        <p className="border-y border-border py-8 text-muted-foreground">
          {before ? 'No older entries.' : 'Nothing has been recorded here yet.'}
        </p>
      ) : (
        <div className="grid gap-10">
          {days.map(({ day, rows: dayRows }) => (
            <section key={day} aria-label={day}>
              <h2 className="border-b-2 border-sprint pb-2 text-[18px] font-bold italic">{day}</h2>
              <ol className="divide-y divide-border border-b border-border">
                {dayRows.map((row) => (
                  <Entry key={row.id} row={row} look={look} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-6">
        {before && (
          <Link href={href({ type: filter.value })} className="font-semibold text-sprint-deep underline-offset-4 hover:underline">
            Back to newest
          </Link>
        )}
        {hasOlder && (
          <Link
            href={href({ type: filter.value, before: rows.at(-1)!.id })}
            className="font-semibold text-sprint-deep underline-offset-4 hover:underline"
          >
            Older entries
          </Link>
        )}
      </div>
    </div>
  )
}

function Entry({ row, look }: { row: AuditRow; look: Lookup }) {
  const by = row.actor_id ? look.person(row.actor_id) : 'EdgeTime system'
  const changes = row.action === 'UPDATE' ? changedFields(row, look) : []
  const fields = row.action === 'UPDATE' ? [] : recordFields(row, look)

  return (
    <li className="grid gap-x-6 py-3 sm:grid-cols-[5.5rem_1fr]">
      <time dateTime={row.occurred_at} className="font-display text-[17px] font-semibold tabular-nums text-muted-foreground">
        {formatTime(row.occurred_at)}
      </time>
      <details className="group min-w-0">
        <summary className="cursor-pointer list-none rounded-sm [&::-webkit-details-marker]:hidden">
          <span className="font-semibold text-night">{describe(row, look)}</span>
          <span className="block text-[15px] text-muted-foreground">
            by {by}
            <span className="ml-2 text-sprint-deep underline-offset-4 group-open:hidden hover:underline">Details</span>
            <span className="ml-2 hidden text-sprint-deep underline-offset-4 group-open:inline hover:underline">Hide details</span>
          </span>
        </summary>
        <dl className="mt-3 grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-1 border-l-[3px] border-ice pl-4 text-[15px]">
          {changes.map((c) => (
            <div key={c.field} className="contents">
              <dt className="text-muted-foreground">{c.field}</dt>
              <dd className="min-w-0 break-words">
                <span className="text-muted-foreground">{c.from}</span>
                <span className="text-muted-foreground">, then </span>
                <span className="font-medium text-night">{c.to}</span>
              </dd>
            </div>
          ))}
          {fields.map((f) => (
            <div key={f.field} className="contents">
              <dt className="text-muted-foreground">{f.field}</dt>
              <dd className="min-w-0 break-words text-night">{f.value}</dd>
            </div>
          ))}
          {changes.length === 0 && fields.length === 0 && <dd className="col-span-2 text-muted-foreground">No field changes.</dd>}
        </dl>
      </details>
    </li>
  )
}
