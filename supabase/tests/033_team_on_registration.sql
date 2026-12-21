-- Team on registration (20270114000000_team_on_registration). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (8). Uses the dev Benin Open (616be094…, registration open), the coach f099e6ee… with his
-- athlete Chidi (male, 40204296…), and one of the organization's admins as manager.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  chidi uuid := '40204296-21ed-4541-a282-5e56d313ff3b';
  men_lj uuid := '2f939b88-443c-46dd-9be4-80931befd685'; men_400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c';
  mgr uuid; men uuid; men2 uuid; women uuid; other uuid; req uuid; ath uuid;
begin
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp and ra.role = 'org_admin' limit 1;
  -- Clean slate for the two events: earlier requests or entries of Chidi would hide the new ones.
  delete from public.registrations where managed_athlete_id = chidi and competition_event_id in (men_lj, men_400);
  delete from public.entries e using public.athletes a where e.athlete_id = a.id and a.managed_athlete_id = chidi and e.competition_event_id in (men_lj, men_400);
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test Edo men', 'men') returning id into men;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test Delta men', 'men') returning id into men2;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test Edo women', 'women') returning id into women;
  select id into other from public.competition_teams where competition_id <> comp limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.register_for_events(comp, array[men_lj], chidi, men);
  insert into r values ('coach asks with a team', (select meet_team_id from public.registrations where managed_athlete_id = chidi and competition_event_id = men_lj) = men);
  begin perform public.register_for_events(comp, array[men_400], chidi, women); insert into r values ('a man cannot pick a women''s team', false);
  exception when check_violation then insert into r values ('a man cannot pick a women''s team', sqlerrm = 'wrong_sex_for_team'); end;
  if other is not null then
    begin perform public.register_for_events(comp, array[men_400], chidi, other); insert into r values ('another meet''s team is refused', false);
    exception when check_violation then insert into r values ('another meet''s team is refused', sqlerrm = 'team_not_in_competition'); end;
  else
    insert into r values ('another meet''s team is refused', true);
  end if;
  perform public.register_for_events(comp, array[men_400], chidi, men2);
  insert into r values ('the latest pick counts for every waiting request',
    (select bool_and(meet_team_id = men2) from public.registrations where managed_athlete_id = chidi and competition_event_id in (men_lj, men_400)));
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select id into req from public.registrations where managed_athlete_id = chidi and competition_event_id = men_lj;
  perform public.decide_registration(req, true);
  select a.id into ath from public.athletes a join public.competitions c on c.organization_id = a.organization_id
    where c.id = comp and a.managed_athlete_id = chidi;
  insert into r values ('accepting puts the athlete in the team', (select team_id from public.team_members where competition_id = comp and athlete_id = ath) = men2);
  -- The organizer moves him; accepting the next request does not undo that.
  update public.team_members set team_id = men where competition_id = comp and athlete_id = ath;
  select id into req from public.registrations where managed_athlete_id = chidi and competition_event_id = men_400;
  perform public.decide_registration(req, true);
  insert into r values ('the organizer''s choice wins', (select team_id from public.team_members where competition_id = comp and athlete_id = ath) = men);
  reset role;

  delete from public.competition_teams where id = men2;
  insert into r values ('removing a team clears it from requests',
    not exists (select 1 from public.registrations where meet_team_id = men2)
    and exists (select 1 from public.registrations where managed_athlete_id = chidi and competition_event_id = men_lj));

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.register_for_events(comp, array[men_lj], chidi, men); insert into r values ('a stranger cannot use the coach''s athlete', false);
  exception when others then insert into r values ('a stranger cannot use the coach''s athlete', true); end;
  reset role;
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
