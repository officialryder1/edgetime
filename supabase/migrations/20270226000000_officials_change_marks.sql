-- Call room and event officials may change or clear a mark too (client), within the event's check-in times. A change still asks for Save again.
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
  -- Locked, so two officials marking the same athlete at once go one after the other.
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
