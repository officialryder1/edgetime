-- Results that change while someone approves them.
-- 1. A save and an approval of the same heat wait for each other: a save shares the heat's lock, an approval has it alone.
--    Whoever comes second sees what the first one did, so nothing is saved into a heat that has just become official.
create or replace function private.withdraw_approval(p_heat uuid, p_reason text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform 1 from public.heats where id = p_heat for share;
  if exists (select 1 from public.heat_approvals where heat_id = p_heat and revoked_at is null) then
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'reason_required' using errcode = '23514';
    end if;
    update public.heat_approvals
      set revoke_reason = left('Corrected: ' || btrim(p_reason), 320)
      where heat_id = p_heat and revoked_at is null;
  end if;
end;
$$;

create or replace function private.guard_result_extra() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if not exists (select 1 from public.heat_assignments a where a.heat_id = new.heat_id and a.entry_id = new.entry_id) then
    raise exception 'not_on_start_list' using errcode = '23514';
  end if;
  perform 1 from public.heats where id = new.heat_id for share;
  if exists (select 1 from public.heat_approvals p where p.heat_id = new.heat_id and p.revoked_at is null) then
    raise exception 'reason_required' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.guard_heat_approval() returns trigger
language plpgsql security definer set search_path to '' as $$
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

  -- This runs before RLS checks the new row, so ask here too: nobody else may hold up the heat or write a DNS.
  if private.can_approve_results(new.event_round_id)
    and exists (select 1 from public.heats h where h.id = new.heat_id and h.event_round_id = new.event_round_id) then
    perform 1 from public.heats where id = new.heat_id for update;
    perform private.absent_to_dns(new.heat_id);
  end if;
  if exists (select 1 from public.heat_approvals a where a.heat_id = new.heat_id and a.revoked_at is null) then
    raise exception 'already_official' using errcode = '23514';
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

-- 2. An approval says what was on the approver's screen: {"results": {entry: revision_no}, "wind": 1.2}, without "wind"
--    where the heat has none to show. Someone else's newer result or wind refuses it. What the approver typed counts as
--    seen, and so does the DNS the database itself writes for someone absent at check-in.
create function public.approve_heat(p_heat uuid, p_seen jsonb, p_first boolean) returns void
language plpgsql set search_path to '' as $$
declare
  h record;
begin
  select id, event_round_id, wind into h from public.heats where id = p_heat for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.heat_approvals a where a.heat_id = p_heat and a.revoked_at is null) then
    raise exception 'already_official' using errcode = '23514';
  end if;
  if (p_seen ? 'wind' and (p_seen ->> 'wind')::numeric is distinct from h.wind) or exists (
    select 1 from public.current_results cr
    where cr.heat_id = p_heat and cr.created_by is distinct from (select auth.uid())
      and cr.reason is distinct from 'Absent at check-in'
      and (p_seen -> 'results' ->> cr.entry_id::text)::integer is distinct from cr.revision_no
  ) then
    raise exception 'results_changed' using errcode = '23514';
  end if;
  if p_first then
    perform public.first_approve_heat(p_heat);
  else
    insert into public.heat_approvals (event_round_id, heat_id) values (h.event_round_id, p_heat);
  end if;
end;
$$;
revoke all on function public.approve_heat(uuid, jsonb, boolean) from public, anon;
grant execute on function public.approve_heat(uuid, jsonb, boolean) to authenticated, service_role;
