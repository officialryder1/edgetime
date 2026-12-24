import { CompetitionStatusLabel } from '@/components/competitions/competition-status'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import type { CompetitionStatus } from '@/lib/competitions'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { changeCompetitionStatus } from '@/app/(app)/competitions/actions'

type Meet = { id: string; name: string; status: CompetitionStatus; published_at: string | null; updated_at: string }

/** Where the meet stands (draft, public, cancelled), what that means, and the buttons that change it. */
export function StatusControls({ meet: c, org, canManage, from, children }: { meet: Meet; org: { name: string; verified_at: string | null }; canManage: boolean; from?: 'details'; children?: React.ReactNode }) {
  const fields = { id: c.id, ...(from && { from }) }
  return (
    <div className={cn('grid gap-x-10', from ? 'gap-y-3 md:pt-2' : 'gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center')}>
      <div className="grid gap-1">
        <CompetitionStatusLabel status={c.status} className="text-[17px]" />
        <p className="max-w-[60ch] text-[15px] text-muted-foreground">
          {c.status === 'draft' &&
            (org.verified_at
              ? `Only people in ${org.name} can see it. Publish it when the details are right.`
              : `Only people in ${org.name} can see it. Publishing opens once EdgeTime has verified ${org.name}.`)}
          {c.status === 'published' && `Anyone can find it on EdgeTime. Published ${formatDate(c.published_at ?? c.updated_at)}.`}
          {c.status === 'cancelled' && 'It is not going ahead. It stays listed so athletes and coaches know.'}
          {children}
        </p>
      </div>
      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          {c.status === 'draft' && org.verified_at && <StatusButton fields={fields} change="publish" label="Publish" primary />}
          {c.status === 'published' && (
            <>
              <StatusButton fields={fields} change="unpublish" label="Move back to draft" />
              <ConfirmAction
                action={changeCompetitionStatus}
                fields={{ ...fields, change: 'cancel' }}
                label="Cancel competition"
                question="Cancel it?"
                confirmLabel="Yes, cancel"
                pendingLabel="Cancelling…"
                summary={c.name}
              />
            </>
          )}
          {c.status === 'cancelled' && <StatusButton fields={fields} change="restore" label="Restore as draft" />}
        </div>
      )}
    </div>
  )
}

export function StatusButton({ fields, change, label, primary = false }: { fields: Record<string, string>; change: string; label: string; primary?: boolean }) {
  return (
    <form action={changeCompetitionStatus}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="change" value={change} />
      <Button type="submit" size="sm" variant={primary ? 'default' : 'outline'}>
        {label}
      </Button>
    </form>
  )
}
