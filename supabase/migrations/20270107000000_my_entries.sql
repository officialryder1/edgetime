-- My meets: the entries an organizer made directly for the caller or for an athlete they look after.
-- Athletes cannot read public.entries. Until now My meets showed only what they asked for (registrations), so an
-- athlete the organizer typed in by hand, or put into one more event, never saw that entry.
-- my_entries() returns the caller's own entries: registry athletes linked to their account (athletes.user_id) or to
-- one of their managed athletes (athletes.managed_athlete_id). Only events the caller may see (not drafts, not hidden).
-- An athlete the organizer typed in with no link to any account stays invisible: nothing ties them to a person.

create function public.my_entries()
returns table (
  entry_id uuid,
  competition_id uuid,
  competition_event_id uuid,
  status public.entry_status,
  managed_athlete_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.competition_id, e.competition_event_id, e.status, a.managed_athlete_id
  from public.entries e
  join public.athletes a on a.id = e.athlete_id
  where (select auth.uid()) is not null
    and (
      a.user_id = (select auth.uid())
      or a.managed_athlete_id in (select m.id from public.managed_athletes m where m.manager_id = (select auth.uid()))
    )
    and private.can_view_event(e.competition_event_id);
$$;

revoke all on function public.my_entries() from public, anon;
grant execute on function public.my_entries() to authenticated;
