-- The call room marks each entry here (checked_in_at) or absent (absent_at). For check-in and results officials a mark
-- is final; managers and referees can still change or clear it. Absent entries are never seeded or sent to timing.
alter table public.entries
  add column absent_at timestamptz,
  add constraint here_or_absent check (checked_in_at is null or absent_at is null);

-- p_mark: 'in', 'absent', or null to clear.
create function public.mark_check_in(p_entry uuid, p_mark text default null)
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
  select en.id, en.competition_id, en.status, en.checked_in_at, en.absent_at, ev.check_in_opens, ev.check_in_closes,
         (select min(r.starts_at) from public.event_rounds r where r.competition_event_id = ev.id) as starts_at
    into e
    from public.entries en join public.competition_events ev on ev.id = en.competition_event_id where en.id = p_entry
    for update of en;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  boss := private.can_manage_competition(e.competition_id) or exists (
    select 1 from public.role_assignments ra
    where ra.competition_id = e.competition_id and ra.user_id = (select auth.uid()) and ra.role = 'referee'
  );
  if not boss and not exists (
    select 1 from public.role_assignments ra
    where ra.competition_id = e.competition_id and ra.user_id = (select auth.uid()) and ra.role in ('results_official', 'check_in_official')
  ) then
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
end;
$$;
revoke all on function public.mark_check_in(uuid, text) from public, anon;
grant execute on function public.mark_check_in(uuid, text) to authenticated;

-- Kept for pages opened before this change; same rules, so it is no way round the lock.
create or replace function public.set_check_in(p_entry uuid, p_in boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.mark_check_in(p_entry, case when p_in then 'in' end);
  return p_in;
end;
$$;
