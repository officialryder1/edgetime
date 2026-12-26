-- Call room officials may be limited to some events too, like head officials (client). has_event_role already reads event_ids for every role.
alter table public.role_assignments
  drop constraint event_ids_for_officials,
  add constraint event_ids_for_officials check (event_ids is null or (role in ('referee', 'results_official', 'check_in_official') and cardinality(event_ids) between 1 and 500));
alter table public.invitations
  drop constraint event_ids_for_officials,
  add constraint event_ids_for_officials check (event_ids is null or (role in ('referee', 'results_official', 'check_in_official') and cardinality(event_ids) between 1 and 500));

-- As before (20270224000000), with the call room.
create or replace function public.set_role_events(p_role uuid, p_events uuid[], p_groups text[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.role_assignments set event_ids = p_events, event_groups = p_groups
    where id = p_role and competition_id is not null and role in ('referee', 'results_official', 'check_in_official')
      and private.can_grant_competition_role(competition_id, role);
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end;
$$;
