-- Entering people who registered (20270118000000_enter_registered). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (10). Uses the dev Benin Open (616be094…, registration open) and the coach f099e6ee…, who is
-- also an admin of its organization, so the refusal is checked with a stranger.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  men_lj uuid := '2f939b88-443c-46dd-9be4-80931befd685'; men_400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c';
  women_400 uuid := '8a98e46e-7796-4ac6-85fb-527cefe1ae54';
  mgr uuid; org uuid; ada uuid; ben uuid; dan uuid; own uuid; team uuid; n integer; before integer;
begin
  select c.organization_id into org from public.competitions c where c.id = comp;
  -- Verified organizations may enter anyone (038), so these refusals are checked for one that is not.
  update public.organizations set verified_at = null where id = org;
  select ra.user_id into mgr from public.role_assignments ra where ra.organization_id = org and ra.role = 'org_admin' limit 1;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club, country_code)
    values (coach, 'Test', 'Ben', 'male', '2007-01-01', 'Test School', 'NG') returning id into ben;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club, country_code)
    values (coach, 'Test', 'Dan', 'male', '2007-01-01', 'Test School', 'NG') returning id into dan;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club, country_code)
    values (coach, 'Test', 'Ada', 'female', '2007-01-01', 'Test School', 'NG') returning id into ada;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth)
    values (org, 'Test', 'Own', 'male', '2005-01-01') returning id into own;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test men', 'men') returning id into team;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.register_for_events(comp, array[men_lj], ben, team);
  perform public.register_for_events(comp, array[women_400], ada);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.enter_athletes(men_lj, '{}', array[ben]); insert into r values ('only managers enter athletes', false);
  exception when insufficient_privilege then insert into r values ('only managers enter athletes', sqlerrm = 'not_allowed'); end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.enter_athletes(men_lj, '{}', array[dan]); insert into r values ('someone who did not register is refused', false);
  exception when check_violation then insert into r values ('someone who did not register is refused', sqlerrm = 'not_registered'); end;
  begin perform public.enter_athletes(men_lj, '{}', '{}', array[gen_random_uuid()]); insert into r values ('an unknown account is refused', false);
  exception when check_violation then insert into r values ('an unknown account is refused', sqlerrm = 'not_registered'); end;

  select count(*) into before from public.athletes where organization_id = org;
  begin perform public.enter_athletes(men_lj, array[own], array[ben, ada]); insert into r values ('a woman cannot enter a men''s event', false);
  exception when check_violation then insert into r values ('a woman cannot enter a men''s event', sqlerrm = 'wrong_sex_for_event'); end;
  insert into r values ('a refusal leaves nothing behind', (select count(*) from public.athletes where organization_id = org) = before
    and not exists (select 1 from public.entries where athlete_id = own));

  n := public.enter_athletes(men_lj, array[own], array[ben]);
  insert into r values ('own and registered athletes go in together', n = 2);
  insert into r values ('the waiting request is accepted with the entry',
    exists (select 1 from public.registrations q join public.entries e on e.id = q.entry_id join public.athletes a on a.id = e.athlete_id
            where q.managed_athlete_id = ben and q.competition_event_id = men_lj and q.status = 'accepted' and a.managed_athlete_id = ben));
  insert into r values ('and puts the athlete in the team asked for',
    (select tm.team_id from public.team_members tm join public.athletes a on a.id = tm.athlete_id where tm.competition_id = comp and a.managed_athlete_id = ben) = team);
  n := public.enter_athletes(men_400, '{}', array[ben]);
  insert into r values ('registered athletes can go in another event', n = 1 and (select count(*) from public.athletes where managed_athlete_id = ben) = 1);
  reset role;

  update public.registrations set status = 'declined' where managed_athlete_id = ada;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.enter_athletes(women_400, '{}', array[ada]); insert into r values ('a declined athlete is refused', false);
  exception when check_violation then insert into r values ('a declined athlete is refused', sqlerrm = 'not_registered'); end;
  reset role;
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
