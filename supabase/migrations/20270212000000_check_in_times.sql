-- When check-in opens and closes for an event, in minutes before its first round starts, so the times follow the
-- schedule when it moves. Empty means no limit, and an event without a start time has none either. Outside the times
-- check-in and results officials are refused; managers and referees can still help someone who is early or late.
alter table public.competition_events
  add column check_in_opens integer check (check_in_opens between 1 and 1440),
  add column check_in_closes integer check (check_in_closes between 0 and 1439),
  add constraint check_in_opens_first check (check_in_opens > check_in_closes);
grant update (check_in_opens, check_in_closes) on public.competition_events to authenticated;

create or replace function public.set_check_in(p_entry uuid, p_in boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  minutes_left numeric;
begin
  select en.id, en.competition_id, en.status, ev.check_in_opens, ev.check_in_closes,
         (select min(r.starts_at) from public.event_rounds r where r.competition_event_id = ev.id) as starts_at
    into e
    from public.entries en join public.competition_events ev on ev.id = en.competition_event_id where en.id = p_entry;
  if not found or not (
    private.can_manage_competition(e.competition_id) or exists (
      select 1 from public.role_assignments ra
      where ra.competition_id = e.competition_id and ra.user_id = (select auth.uid()) and ra.role in ('results_official', 'referee', 'check_in_official')
    )
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_in and e.status = 'scratched' then
    raise exception 'scratched' using errcode = '23514';
  end if;
  -- Null when the event has no start time; then nothing below applies.
  minutes_left := extract(epoch from e.starts_at - now()) / 60;
  if (minutes_left > e.check_in_opens or minutes_left <= e.check_in_closes)
    and not private.can_manage_competition(e.competition_id)
    and not exists (
      select 1 from public.role_assignments ra
      where ra.competition_id = e.competition_id and ra.user_id = (select auth.uid()) and ra.role = 'referee'
    ) then
    raise exception using message = case when minutes_left > e.check_in_opens then 'not_open_yet' else 'closed' end, errcode = '23514';
  end if;
  update public.entries
    set checked_in_at = case when p_in then coalesce(checked_in_at, now()) end,
        checked_in_by = case when p_in then coalesce(checked_in_by, (select auth.uid())) end
    where id = p_entry;
  return p_in;
end;
$$;

-- "Use as template" copies the times too.
do $do$
declare
  def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  spot text := 'where n.id = v.new_id and (o.max_entries is not null or o.entry_standard is not null);';
begin
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  execute replace(def, spot, spot || '
  update public.competition_events n set check_in_opens = o.check_in_opens, check_in_closes = o.check_in_closes
    from _ev v join public.competition_events o on o.id = v.old_id where n.id = v.new_id and (o.check_in_opens is not null or o.check_in_closes is not null);');
end;
$do$;
