-- "Use as template": copy a past meet's setup (age groups, events with their rounds, schedule and advancement
-- rules, scoring points) into a new meet that has no events yet. Round times move by the gap between the two
-- start days, so 10:30 on day 1 stays 10:30 on day 1. Athletes, entries, bibs and results are never copied.
-- Runs as the caller: RLS and the usual triggers apply (timing numbers are given in the old meet's order).
create function public.copy_competition_setup(p_from uuid, p_to uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  shift interval;
  copied integer;
begin
  if p_from is null or p_to is null or p_from = p_to
     or not private.can_manage_competition(p_from) or not private.can_manage_competition(p_to) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.competition_events where competition_id = p_to)
     or exists (select 1 from public.age_groups where competition_id = p_to) then
    raise exception 'target_not_empty' using errcode = '22023';
  end if;

  -- Whole days between the two start dates, in the new meet's time zone.
  select ((t.starts_at at time zone t.timezone)::date - (f.starts_at at time zone f.timezone)::date) * interval '1 day'
    into shift
  from public.competitions f, public.competitions t where f.id = p_from and t.id = p_to;

  update public.competitions t set scoring_points = f.scoring_points
  from public.competitions f where f.id = p_from and t.id = p_to;

  -- New rows are matched to old ones by their natural keys (age group name; event, sex and age group).
  insert into public.age_groups (competition_id, name, min_age, max_age, sort_order)
    select p_to, g.name, g.min_age, g.max_age, g.sort_order from public.age_groups g where g.competition_id = p_from;

  insert into public.competition_events (competition_id, event_code, sex, age_group_id)
    select p_to, e.event_code, e.sex, ng.id
    from public.competition_events e
    left join public.age_groups og on og.id = e.age_group_id
    left join public.age_groups ng on ng.competition_id = p_to and ng.name = og.name
    where e.competition_id = p_from
    order by e.timing_number nulls last, e.id;
  get diagnostics copied = row_count;

  drop table if exists pg_temp._ev;
  create temp table _ev on commit drop as
    select e.id as old_id, n.id as new_id, e.hidden
    from public.competition_events e
    left join public.age_groups og on og.id = e.age_group_id
    join public.competition_events n on n.competition_id = p_to and n.event_code = e.event_code and n.sex = e.sex
      and n.age_group_id is not distinct from (select ng.id from public.age_groups ng where ng.competition_id = p_to and ng.name = og.name)
    where e.competition_id = p_from;

  update public.competition_events n set hidden = true from _ev v where n.id = v.new_id and v.hidden;

  -- Each new event already has a default final; the old rounds replace it.
  insert into public.event_rounds (competition_event_id, kind, starts_at, advance_by_place, advance_by_time)
    select v.new_id, r.kind, r.starts_at + shift, r.advance_by_place, r.advance_by_time
    from public.event_rounds r join _ev v on v.old_id = r.competition_event_id
  on conflict (competition_event_id, kind) do update
    set starts_at = excluded.starts_at, advance_by_place = excluded.advance_by_place, advance_by_time = excluded.advance_by_time;
  delete from public.event_rounds r using _ev v
    where r.competition_event_id = v.new_id
      and not exists (select 1 from public.event_rounds o where o.competition_event_id = v.old_id and o.kind = r.kind);

  return copied;
end;
$$;

revoke all on function public.copy_competition_setup(uuid, uuid) from public, anon;
grant execute on function public.copy_competition_setup(uuid, uuid) to authenticated;
