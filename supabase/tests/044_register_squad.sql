-- Whole-team entry (20270126000000_register_squad). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (10). Uses the dev Benin Open (616be094…, registration open) and the coach f099e6ee… with
-- Amaka and Funke (women) and Chidi (man).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  amaka uuid := '314d0cd4-83ac-4847-8b8a-16bdba27d0e2'; funke uuid := '0845f595-4e4d-4fe0-8e3c-f459961410b3'; chidi uuid := '40204296-21ed-4541-a282-5e56d313ff3b';
  w100 uuid := '7be9b41f-d5c0-41e5-a1a0-9e5dbc597889'; w400 uuid := '8a98e46e-7796-4ac6-85fb-527cefe1ae54'; m400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c';
  women uuid; men uuid; n integer;
begin
  delete from public.registrations where user_id = coach and competition_id = comp and managed_athlete_id in (amaka, funke, chidi);
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test Edo women', 'women') returning id into women;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Test Edo men', 'men') returning id into men;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';

  begin perform public.register_squad(comp, array[amaka, chidi], array[w100, w100]); insert into r values ('a man in a women''s event is refused', false);
  exception when check_violation then insert into r values ('a man in a women''s event is refused', sqlerrm = 'wrong_sex_for_event'); end;
  insert into r values ('one refusal sends nothing', not exists (select 1 from public.registrations where managed_athlete_id in (amaka, chidi)));

  n := public.register_squad(comp, array[amaka, amaka, funke, chidi, chidi], array[w100, w400, w100, m400, m400], women, men);
  insert into r values ('every pair becomes one request', n = 4);
  insert into r values ('women get the women''s team, men the men''s',
    (select bool_and(meet_team_id = case when managed_athlete_id = chidi then men else women end) from public.registrations where managed_athlete_id in (amaka, funke, chidi)));
  n := public.register_squad(comp, array[amaka, funke], array[w100, w400]);
  insert into r values ('only new requests are counted', n = 1);
  insert into r values ('with no team picked the earlier one is kept',
    (select meet_team_id from public.registrations where managed_athlete_id = funke and competition_event_id = w400) = women);

  begin perform public.register_squad(comp, array[]::uuid[], array[]::uuid[]); insert into r values ('nothing ticked is refused', false);
  exception when check_violation then insert into r values ('nothing ticked is refused', sqlerrm = 'choose_events'); end;
  begin perform public.register_squad(comp, array[null]::uuid[], array[w100]); insert into r values ('an empty athlete never enters the coach', false);
  exception when insufficient_privilege then insert into r values ('an empty athlete never enters the coach', sqlerrm = 'athlete_not_yours'); end;
  begin perform public.register_squad(comp, array[gen_random_uuid()], array[w100]); insert into r values ('someone else''s athlete is refused', false);
  exception when insufficient_privilege then insert into r values ('someone else''s athlete is refused', sqlerrm = 'athlete_not_yours'); end;
  reset role;

  insert into r values ('signed-out visitors cannot call it', not has_function_privilege('anon', 'public.register_squad(uuid, uuid[], uuid[], uuid, uuid, jsonb)', 'execute'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where not ok), 'none') as failed from r;
rollback;
