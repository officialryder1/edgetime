-- Age groups are chosen on the Schedule page only (client's request): Events ticks an event for a gender, and Schedule
-- gives it its age groups, for several events at once.

-- Adds p_groups to every event given (an event and gender counts once), beside the age groups each already has. An event
-- without an age group moves to the first new one. All or nothing; set_event_age_groups checks who may do it.
create function public.add_event_age_groups(p_events uuid[], p_groups uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  ev record;
begin
  if coalesce(cardinality(p_events), 0) = 0 or coalesce(cardinality(p_groups), 0) = 0 then
    raise exception 'pick_age_group' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_events) x(id) where not exists (select 1 from public.competition_events e where e.id = x.id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  for ev in
    select distinct on (e.competition_id, e.event_code, e.sex) e.id, e.competition_id, e.event_code, e.sex
    from public.competition_events e
    where e.id = any (p_events)
    order by e.competition_id, e.event_code, e.sex, e.age_group_id nulls first
  loop
    perform public.set_event_age_groups(ev.id, p_groups || array(
      select e.age_group_id from public.competition_events e
      where e.competition_id = ev.competition_id and e.event_code = ev.event_code and e.sex = ev.sex and e.age_group_id is not null));
  end loop;
end;
$$;
revoke all on function public.add_event_age_groups(uuid[], uuid[]) from public, anon;
grant execute on function public.add_event_age_groups(uuid[], uuid[]) to authenticated;
