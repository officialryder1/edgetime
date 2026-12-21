-- "Start from a past competition" also copies the age-group rule (20270110000000_age_date): which day ages count on.
-- A chosen date moves by whole years with the meet (1 January 2027 for a 2027 meet becomes 1 January 2028 for a 2028
-- one), not by the days the schedule moves, which would land it on 30 or 31 December. score_by is not copied: the
-- meet's teams are not copied either, so scoring by teams would leave every athlete scoring for nobody.
-- Otherwise the same as 20270103000000_copy_competition_setup.

create or replace function public.copy_competition_setup(p_from uuid, p_to uuid)
returns integer
language plpgsql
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

  select ((t.starts_at at time zone t.timezone)::date - (f.starts_at at time zone f.timezone)::date) * interval '1 day'
    into shift
  from public.competitions f, public.competitions t where f.id = p_from and t.id = p_to;

  update public.competitions t
  set scoring_points = f.scoring_points,
      age_counted = f.age_counted,
      age_date = case when f.age_counted = 'date' then (f.age_date + make_interval(years =>
        extract(year from t.starts_at at time zone t.timezone)::integer
        - extract(year from f.starts_at at time zone f.timezone)::integer))::date end
  from public.competitions f where f.id = p_from and t.id = p_to;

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
