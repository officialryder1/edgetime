-- Client video 2026-12-26: "Take requests" asks what decides who gets in: a number of entries, a personal best (each
-- event's entry standard, so for each gender and age group), or both. The numbers not chosen are kept but not used.
-- Both is how it worked so far, so saved meets do not change.
alter table public.competitions add column limit_by text not null default 'both' check (limit_by in ('entries', 'standard', 'both'));
grant update (limit_by) on public.competitions to authenticated;
-- A new meet that takes requests starts with accepting by itself, like one that is switched on later.
grant insert (accept_automatically) on public.competitions to authenticated;

create or replace function private.event_full(p_event uuid)
returns boolean
language sql
volatile security definer
set search_path = ''
as $$
  select e.max_entries is not null and c.limit_by <> 'standard'
    and (select count(*) from public.entries n where n.competition_event_id = e.id and n.status = 'entered') >= e.max_entries
  from public.competition_events e join public.competitions c on c.id = e.competition_id where e.id = p_event;
$$;

create or replace function private.meets_standard(p_event uuid, p_pb integer, p_sb integer)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select e.entry_standard is null or c.limit_by = 'entries' or coalesce(
    case when d.result_type = 'time' then least(p_pb, p_sb) <= e.entry_standard else greatest(p_pb, p_sb) >= e.entry_standard end, false)
  from public.competition_events e join public.event_definitions d on d.code = e.event_code
    join public.competitions c on c.id = e.competition_id where e.id = p_event;
$$;

-- Switching requests on switches accepting by itself on; it can be switched off again after.
create function private.requests_accept_automatically()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.accept_automatically := true;
  return new;
end;
$$;
revoke all on function private.requests_accept_automatically() from public;
create trigger requests_accept_automatically before update of registration_open on public.competitions
  for each row when (new.registration_open and not old.registration_open) execute function private.requests_accept_automatically();

-- "Use as template" carries the choice.
do $do$
declare
  def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  spot text := 'accept_automatically = f.accept_automatically,';
begin
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  execute replace(def, spot, spot || ' limit_by = f.limit_by,');
end;
$do$;
