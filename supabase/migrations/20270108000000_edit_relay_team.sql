-- Coaches change a relay team request while it waits for the organizer: its name, runners, order and reserves.
-- edit_relay_team() replaces the caller's own pending team request with the new team, through register_relay_team(),
-- so every rule (deadline, eligibility, whose athletes, mixed teams, one team per runner) is checked the same way.
-- Both happen in one transaction: if the new team is refused, the old request stays as it was.
-- Returns the id of the new request. Decided requests (accepted or declined) cannot be changed here.

create function public.edit_relay_team(p_id uuid, p_team_name text, p_athletes uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  select reg.competition_id, reg.competition_event_id into r
    from public.registrations reg
    where reg.id = p_id and reg.user_id = (select auth.uid()) and reg.status = 'pending' and reg.team_name is not null
    for update;
  if not found then raise exception 'not_editable' using errcode = '23514'; end if;
  delete from public.registrations where id = p_id;
  return public.register_relay_team(r.competition_id, r.competition_event_id, p_team_name, p_athletes);
end;
$$;

revoke all on function public.edit_relay_team(uuid, text, uuid[]) from public, anon;
grant execute on function public.edit_relay_team(uuid, text, uuid[]) to authenticated;
