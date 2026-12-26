-- Officials for chosen events: a referee (head official) or results official (event official) may be limited to some events of a meet.
-- Null means every event. The call room saves an event when everyone in it is marked; absent athletes then get DNS on their own.
alter table public.role_assignments
  add column event_ids uuid[],
  add constraint event_ids_for_officials check (event_ids is null or (role in ('referee', 'results_official') and cardinality(event_ids) between 1 and 500));
alter table public.invitations
  add column event_ids uuid[],
  add constraint event_ids_for_officials check (event_ids is null or (role in ('referee', 'results_official') and cardinality(event_ids) between 1 and 500));
-- Invitations are written column by column.
grant insert (event_ids) on public.invitations to authenticated;
alter table public.competition_events
  add column check_in_saved_at timestamptz;

create function private.has_event_role(ev uuid, roles public.app_role[])
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.competition_events e
    join public.role_assignments ra on ra.competition_id = e.competition_id
    where e.id = ev and ra.user_id = (select auth.uid()) and ra.role = any (roles)
      and (ra.event_ids is null or e.id = any (ra.event_ids))
  );
$$;
revoke all on function private.has_event_role(uuid, public.app_role[]) from public, anon;
grant execute on function private.has_event_role(uuid, public.app_role[]) to authenticated;

create or replace function private.can_enter_results(round uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.can_manage_round(round) or exists (
    select 1 from public.event_rounds r
    where r.id = round and private.has_event_role(r.competition_event_id, array['results_official', 'referee']::public.app_role[])
  );
$$;

create or replace function private.can_approve_results(round uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.can_manage_round(round) or exists (
    select 1 from public.event_rounds r
    where r.id = round and private.has_event_role(r.competition_event_id, array['referee']::public.app_role[])
  );
$$;

-- As before (20270213000000), with officials limited to their events; a changed mark means the event must be saved again.
create or replace function public.mark_check_in(p_entry uuid, p_mark text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  boss boolean;
  current_mark text;
  minutes_left numeric;
begin
  -- Locked, so of two officials marking the same athlete at once only the first counts.
  select en.id, en.competition_id, en.competition_event_id, en.status, en.checked_in_at, en.absent_at, ev.check_in_opens, ev.check_in_closes,
         (select min(r.starts_at) from public.event_rounds r where r.competition_event_id = ev.id) as starts_at
    into e
    from public.entries en join public.competition_events ev on ev.id = en.competition_event_id where en.id = p_entry
    for update of en;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  boss := private.can_manage_competition(e.competition_id) or private.has_event_role(e.competition_event_id, array['referee']::public.app_role[]);
  if not boss and not private.has_event_role(e.competition_event_id, array['results_official', 'check_in_official']::public.app_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_mark not in ('in', 'absent') then raise exception 'bad_mark' using errcode = '22023'; end if;

  current_mark := case when e.checked_in_at is not null then 'in' when e.absent_at is not null then 'absent' end;
  -- Sent twice (a phone that lost its connection): already done.
  if p_mark is not distinct from current_mark then return; end if;
  if current_mark is not null and not boss then raise exception 'locked' using errcode = '23514'; end if;
  if p_mark is not null and e.status = 'scratched' then raise exception 'scratched' using errcode = '23514'; end if;
  -- Null when the event has no start time; then nothing below applies.
  minutes_left := extract(epoch from e.starts_at - now()) / 60;
  if not boss and (minutes_left > e.check_in_opens or minutes_left <= e.check_in_closes) then
    raise exception using message = case when minutes_left > e.check_in_opens then 'not_open_yet' else 'closed' end, errcode = '23514';
  end if;

  update public.entries
    set checked_in_at = case when p_mark = 'in' then now() end,
        absent_at = case when p_mark = 'absent' then now() end,
        checked_in_by = case when p_mark is not null then (select auth.uid()) end
    where id = p_entry;
  update public.competition_events set check_in_saved_at = null where id = e.competition_event_id and check_in_saved_at is not null;
end;
$$;

-- DNS for whoever is absent in this heat and has no result there. Not for someone who has competed in this event after all.
create function private.absent_to_dns(p_heat uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.result_revisions (event_round_id, heat_id, entry_id, status, reason)
  select a.event_round_id, a.heat_id, a.entry_id, 'dns', 'Absent at check-in'
  from public.heat_assignments a
  join public.entries en on en.id = a.entry_id
  where a.heat_id = p_heat and en.absent_at is not null
    and not exists (select 1 from public.result_revisions r where r.heat_id = a.heat_id and r.entry_id = a.entry_id)
    and not exists (select 1 from public.result_revisions r where r.entry_id = a.entry_id and r.status = 'ok')
    and not exists (select 1 from public.heat_approvals p where p.heat_id = a.heat_id and p.revoked_at is null);
$$;
revoke all on function private.absent_to_dns(uuid) from public, anon, authenticated;

-- Not before the first result: any result locks the start list for good.
create function private.dns_with_first_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reason is distinct from 'Absent at check-in' then
    perform private.absent_to_dns(new.heat_id);
  end if;
  return null;
end;
$$;
revoke all on function private.dns_with_first_result() from public, anon, authenticated;
create trigger result_revisions_absent after insert on public.result_revisions
  for each row execute function private.dns_with_first_result();

-- The call room is done with an event: everyone is marked.
create function public.save_check_in(p_event uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  comp uuid;
  saved timestamptz := now();
begin
  select competition_id into comp from public.competition_events where id = p_event for update;
  if not found or not (
    private.can_manage_competition(comp)
    or private.has_event_role(p_event, array['referee', 'results_official', 'check_in_official']::public.app_role[])
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.entries where competition_event_id = p_event and status = 'entered' and checked_in_at is null and absent_at is null) then
    raise exception 'unmarked' using errcode = '23514';
  end if;
  update public.competition_events set check_in_saved_at = saved where id = p_event;
  -- Heats that already have results are locked, so their absent athletes can get DNS now.
  perform private.absent_to_dns(h.id)
    from public.heats h join public.event_rounds r on r.id = h.event_round_id
    where r.competition_event_id = p_event and exists (select 1 from public.result_revisions x where x.heat_id = h.id);
  return saved;
end;
$$;
revoke all on function public.save_check_in(uuid) from public, anon;
grant execute on function public.save_check_in(uuid) to authenticated;

-- As before, but absent athletes get their DNS first, and a DNS from check-in does not count as entering results.
create or replace function private.guard_heat_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  two_people boolean;
begin
  if tg_op = 'DELETE' then
    raise exception 'append_only' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if old.revoked_at is not null or new.revoke_reason is null then
      raise exception 'append_only' using errcode = '42501';
    end if;
    new.id := old.id;
    new.event_round_id := old.event_round_id;
    new.heat_id := old.heat_id;
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
    new.revoked_at := now();
    new.revoked_by := (select auth.uid());
    return new;
  end if;

  new.approved_by := (select auth.uid());
  new.approved_at := now();
  new.revoked_at := null;
  new.revoked_by := null;
  new.revoke_reason := null;

  if exists (select 1 from public.heat_approvals a where a.heat_id = new.heat_id and a.revoked_at is null) then
    raise exception 'already_official' using errcode = '23514';
  end if;
  -- This runs before RLS checks the new row, so ask here too: nobody else may write a DNS.
  if private.can_approve_results(new.event_round_id)
    and exists (select 1 from public.heats h where h.id = new.heat_id and h.event_round_id = new.event_round_id) then
    perform private.absent_to_dns(new.heat_id);
  end if;
  if not exists (select 1 from public.heat_assignments a where a.heat_id = new.heat_id)
    or exists (
      select 1 from public.heat_assignments a
      where a.heat_id = new.heat_id
        and not exists (select 1 from public.current_results r where r.heat_id = a.heat_id and r.entry_id = a.entry_id)
    ) then
    raise exception 'results_incomplete' using errcode = '23514';
  end if;

  select c.two_person_approval into two_people
  from public.event_rounds r
  join public.competition_events e on e.id = r.competition_event_id
  join public.competitions c on c.id = e.competition_id
  where r.id = new.event_round_id;

  if two_people and exists (
    select 1 from public.current_results cr
    where cr.heat_id = new.heat_id and cr.created_by = new.approved_by and cr.reason is distinct from 'Absent at check-in'
  ) then
    raise exception 'same_person' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Null gives every event. Whoever may hand out the role may change its events.
create function public.set_role_events(p_role uuid, p_events uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.role_assignments set event_ids = p_events
    where id = p_role and competition_id is not null and role in ('referee', 'results_official')
      and private.can_grant_competition_role(competition_id, role);
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.set_role_events(uuid, uuid[]) from public, anon;
grant execute on function public.set_role_events(uuid, uuid[]) to authenticated;

-- As before; a second invitation to the same role adds its events to the ones they have.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invitations;
  me uuid := auth.uid();
  my_email text;
  my_confirmed timestamptz;
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  select * into inv
  from public.invitations
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
  for update;

  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if inv.accepted_at is not null then raise exception 'accepted' using errcode = '22023'; end if;
  if inv.revoked_at is not null then raise exception 'revoked' using errcode = '22023'; end if;
  if inv.expires_at < now() then raise exception 'expired' using errcode = '22023'; end if;

  select email, email_confirmed_at into my_email, my_confirmed from auth.users where id = me;
  if my_confirmed is null then raise exception 'email_unconfirmed' using errcode = '42501'; end if;
  if lower(my_email) <> lower(inv.email) then raise exception 'wrong_email' using errcode = '42501'; end if;

  if inv.competition_id is null then
    insert into public.role_assignments (user_id, role, organization_id, granted_by)
    values (me, inv.role, inv.organization_id, inv.invited_by)
    on conflict do nothing;
  else
    insert into public.role_assignments as ra (user_id, role, competition_id, granted_by, event_ids)
    values (me, inv.role, inv.competition_id, inv.invited_by, inv.event_ids)
    on conflict on constraint role_assignments_unique do update
      set event_ids = case when ra.event_ids is not null and excluded.event_ids is not null
        then (select array_agg(distinct x) from unnest(ra.event_ids || excluded.event_ids) x) end;
  end if;

  update public.invitations set accepted_at = now(), accepted_by = me where id = inv.id;

  return coalesce(inv.competition_id, inv.organization_id);
end;
$$;
