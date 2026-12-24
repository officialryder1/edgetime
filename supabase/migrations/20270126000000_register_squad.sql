-- A coach asks to enter many of their athletes at once, all or nothing. Each pair p_athletes[i], p_events[i] is one
-- request; register_for_events() makes every check for each athlete. The teams are the meet's own, by the athlete's
-- gender; with none given an athlete keeps the team they already asked for in this meet.
create function public.register_squad(
  p_competition uuid, p_athletes uuid[], p_events uuid[], p_women_team uuid default null, p_men_team uuid default null
) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  a record;
  team uuid;
  added integer := 0;
begin
  if coalesce(cardinality(p_events), 0) = 0 or cardinality(p_events) > 2000 then
    raise exception 'choose_events' using errcode = '23514';
  end if;
  for a in
    select x.athlete, array_agg(distinct x.event) as events, (select m.sex from public.managed_athletes m where m.id = x.athlete) as sex
    from unnest(p_athletes, p_events) as x(athlete, event)
    group by x.athlete
  loop
    -- An empty athlete would mean the account holder to register_for_events().
    if a.athlete is null then raise exception 'athlete_not_yours' using errcode = '42501'; end if;
    team := coalesce(
      case a.sex when 'female' then p_women_team when 'male' then p_men_team end,
      (select r.meet_team_id from public.registrations r
        where r.competition_id = p_competition and r.user_id = (select auth.uid()) and r.managed_athlete_id = a.athlete
          and r.status <> 'declined' and r.meet_team_id is not null
        order by r.created_at desc limit 1));
    added := added + public.register_for_events(p_competition, a.events, a.athlete, team);
  end loop;
  return added;
end;
$$;
revoke all on function public.register_squad(uuid, uuid[], uuid[], uuid, uuid) from public, anon;
grant execute on function public.register_squad(uuid, uuid[], uuid[], uuid, uuid) to authenticated;
