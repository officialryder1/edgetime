-- A hand-set Q or q and a reaction time are part of what someone approves (20270307000000 left them out).
-- 1. As for a result, an attempt or the wind: a change takes the first of two approvals back.
create trigger result_extras_first_approval after insert or update on public.result_extras
  for each row execute function private.clear_first_approval();

-- 2. p_seen may also carry "advance" {entry: "Q"} and "reaction" {entry: 145}, as shown to the approver with their own
--    changes; an entry left out had nothing. Without the key the page has no such column, so there is nothing to compare.
create or replace function public.approve_heat(p_heat uuid, p_seen jsonb, p_first boolean) returns void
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
  ) or exists (
    select 1 from public.result_extras x
    where x.heat_id = p_heat and (
      (p_seen ? 'advance' and p_seen -> 'advance' ->> x.entry_id::text is distinct from x.advance)
      or (p_seen ? 'reaction' and (p_seen -> 'reaction' ->> x.entry_id::text)::integer is distinct from x.reaction))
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
