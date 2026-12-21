-- Relay team requests with a meet team (20270115000000_relay_meet_team). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (7). Uses the dev Benin Open (616be094…, registration open), its women's 4 × 100m
-- (243aca6c…), the coach f099e6ee… and four of his female athletes, and one of the organization's admins as manager.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  relay uuid := '243aca6c-93d5-448f-a253-1e58e2981877';
  mgr uuid; runners uuid[]; women uuid; men uuid; mixed uuid; other uuid; req uuid; first_runner uuid;
begin
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp and ra.role = 'org_admin' limit 1;
  select array_agg(id order by last_name) into runners
    from (select id, last_name from public.managed_athletes where manager_id = coach and sex = 'female' order by last_name limit 4) x;
  -- Earlier team requests and the relay's existing teams would count the runners as taken.
  delete from public.registrations where user_id = coach and competition_event_id = relay;
  delete from public.relay_members m using public.entries e where e.id = m.entry_id and e.competition_event_id = relay;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test women', 'women') returning id into women;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test men', 'men') returning id into men;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test mixed', 'mixed') returning id into mixed;
  select id into other from public.competition_teams where competition_id <> comp limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  req := public.register_relay_team(comp, relay, 'Test Relay A', runners, women);
  insert into r values ('relay request keeps its meet team', (select meet_team_id from public.registrations where id = req) = women);
  begin perform public.edit_relay_team(req, 'Test Relay A', runners, men); insert into r values ('women cannot run for a men''s team', false);
  exception when check_violation then insert into r values ('women cannot run for a men''s team', sqlerrm = 'runner_wrong_sex_for_team'); end;
  insert into r values ('a refused change leaves the request as it was', (select meet_team_id from public.registrations where id = req) = women);
  if other is not null then
    begin perform public.edit_relay_team(req, 'Test Relay A', runners, other); insert into r values ('another meet''s team is refused', false);
    exception when check_violation then insert into r values ('another meet''s team is refused', sqlerrm = 'team_not_in_competition'); end;
  else
    insert into r values ('another meet''s team is refused', true);
  end if;
  req := public.edit_relay_team(req, 'Test Relay A', runners, mixed);
  insert into r values ('changing the team moves the request to it', (select meet_team_id from public.registrations where id = req) = mixed);
  reset role;

  -- The organizer already put the first runner in the women's team; accepting keeps that.
  first_runner := private.registry_athlete((select organization_id from public.competitions where id = comp), coach, runners[1]);
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.team_members (competition_id, team_id, athlete_id) values (comp, women, first_runner)
    on conflict (competition_id, athlete_id) do update set team_id = excluded.team_id;
  perform public.decide_registration(req, true);
  insert into r values ('accepting puts the other runners in the meet team',
    (select count(*) from public.team_members tm join public.athletes a on a.id = tm.athlete_id
      where tm.competition_id = comp and tm.team_id = mixed and a.managed_athlete_id = any (runners)) = 3);
  insert into r values ('the organizer''s choice wins', (select team_id from public.team_members where competition_id = comp and athlete_id = first_runner) = women);
  reset role;
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
