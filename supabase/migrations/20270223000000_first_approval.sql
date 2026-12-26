-- Two steps for officials: a first official approves a heat (pending), then a head official who is someone else makes it official.
-- Any later change to the heat takes the first approval back. Managers may still finish a heat themselves.
create table public.heat_first_approvals (
  heat_id uuid primary key references public.heats (id) on delete cascade,
  event_round_id uuid not null references public.event_rounds (id) on delete cascade,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz not null default now()
);
create index heat_first_approvals_round_idx on public.heat_first_approvals (event_round_id);
create index heat_first_approvals_by_idx on public.heat_first_approvals (approved_by);
alter table public.heat_first_approvals enable row level security;
revoke all on public.heat_first_approvals from anon, authenticated;
grant select on public.heat_first_approvals to authenticated;
create policy "heat_first_approvals: staff see them" on public.heat_first_approvals
  for select to authenticated
  using (private.is_round_staff(event_round_id) or private.can_enter_results(event_round_id));
create trigger heat_first_approvals_audit after insert or delete on public.heat_first_approvals
  for each row execute function private.audit_row();

-- Every athlete of the heat has a result.
create function private.heat_complete(p_heat uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.heat_assignments a where a.heat_id = p_heat)
    and not exists (
      select 1 from public.heat_assignments a
      where a.heat_id = p_heat
        and not exists (select 1 from public.current_results r where r.heat_id = a.heat_id and r.entry_id = a.entry_id)
    );
$$;
revoke all on function private.heat_complete(uuid) from public, anon, authenticated;

create function public.first_approve_heat(p_heat uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  round uuid;
begin
  select event_round_id into round from public.heats where id = p_heat for update;
  if not found or not private.can_enter_results(round) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.heat_approvals where heat_id = p_heat and revoked_at is null) then
    raise exception 'already_official' using errcode = '23514';
  end if;
  perform private.absent_to_dns(p_heat);
  if not private.heat_complete(p_heat) then
    raise exception 'results_incomplete' using errcode = '23514';
  end if;
  insert into public.heat_first_approvals (heat_id, event_round_id, approved_by)
    values (p_heat, round, (select auth.uid()))
    on conflict (heat_id) do nothing;
end;
$$;
revoke all on function public.first_approve_heat(uuid) from public, anon;
grant execute on function public.first_approve_heat(uuid) to authenticated;

create function private.clear_first_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  delete from public.heat_first_approvals
    where heat_id = coalesce(changed ->> 'heat_id', changed ->> 'id')::uuid;
  return null;
end;
$$;
revoke all on function private.clear_first_approval() from public, anon, authenticated;
create trigger result_revisions_first_approval after insert on public.result_revisions
  for each row when (new.reason is distinct from 'Absent at check-in') execute function private.clear_first_approval();
create trigger field_attempts_first_approval after insert or update or delete on public.field_attempts
  for each row execute function private.clear_first_approval();
create trigger heats_first_approval after update of wind on public.heats
  for each row when (new.wind is distinct from old.wind) execute function private.clear_first_approval();
create trigger heat_approvals_first_approval after update on public.heat_approvals
  for each row when (old.revoked_at is null and new.revoked_at is not null) execute function private.clear_first_approval();

-- As before (20270222000000); with two people asked for, a head official gives the second approval, never the first.
create or replace function private.guard_heat_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  two_people boolean;
  first_by uuid;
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
  if not private.heat_complete(new.heat_id) then
    raise exception 'results_incomplete' using errcode = '23514';
  end if;

  select c.two_person_approval into two_people
  from public.event_rounds r
  join public.competition_events e on e.id = r.competition_event_id
  join public.competitions c on c.id = e.competition_id
  where r.id = new.event_round_id;

  if two_people then
    if exists (
      select 1 from public.current_results cr
      where cr.heat_id = new.heat_id and cr.created_by = new.approved_by and cr.reason is distinct from 'Absent at check-in'
    ) then
      raise exception 'same_person' using errcode = '42501';
    end if;
    if not private.can_manage_round(new.event_round_id) then
      -- Locked, so a change to the results at this moment waits for us or is seen by us.
      select approved_by into first_by from public.heat_first_approvals where heat_id = new.heat_id for update;
      if not found then raise exception 'first_approval_needed' using errcode = '23514'; end if;
      if first_by = new.approved_by then raise exception 'same_approver' using errcode = '42501'; end if;
    end if;
  end if;
  return new;
end;
$$;
