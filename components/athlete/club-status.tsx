import { leaveClub } from '@/app/(athlete)/club-actions'
import { SupportLink } from '@/components/site/support-link'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'

export type ClubStanding = { managed_athlete_id: string | null; club: string; status: string }

/** Where an athlete stands with a club that has its own EdgeTime account. `id` and `name` are set for a coach's athlete. */
export function ClubStatus({ standing: s, id = '', name = 'you' }: { standing: ClubStanding; id?: string; name?: string }) {
  const own = !id
  if (s.status === 'left') {
    return (
      <form action={leaveClub} className="flex flex-wrap items-center gap-x-2 text-[15px]">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="leave" value="0" />
        <span className="text-muted-foreground">Not in {s.club}.</span>
        <Button type="submit" size="sm" variant="ghost" className="text-sprint-deep" aria-label={own ? undefined : `Ask to join: ${name}`}>
          Ask to join
        </Button>
      </form>
    )
  }
  if (s.status === 'declined') {
    return (
      <p className="text-[15px] text-muted-foreground">
        {s.club} did not confirm {own ? 'you as a member' : 'this athlete'}. Wrong club? <SupportLink subject="Correct a club" />.
      </p>
    )
  }
  const member = s.status === 'accepted'
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-[15px]">
      <span className={member ? 'font-semibold text-night' : 'text-muted-foreground'}>
        {member ? `Member of ${s.club}` : `Waiting for ${s.club} to confirm`}
      </span>
      <ConfirmAction
        action={leaveClub}
        fields={{ id, leave: '1' }}
        label={member ? 'Leave' : 'Cancel'}
        question={member ? 'Leave the club?' : 'Stop asking?'}
        confirmLabel={member ? 'Yes, leave' : 'Yes, stop'}
        pendingLabel="Saving…"
        summary={own ? s.club : `${name}, ${s.club}`}
      />
    </div>
  )
}
