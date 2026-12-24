-- Creating an athlete from the entries search (20270123000000_create_entrant). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (13). Uses the dev Benin Open (verified organization), its men's 400m and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; boss uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  men_400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c'; org uuid; a uuid; outsider uuid := gen_random_uuid();
begin
  select c.organization_id into org from public.competitions c where c.id = comp;
  insert into auth.users (id, email, aud, role) values (outsider, 'zz-outsider@example.test', 'authenticated', 'authenticated');
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth) values (boss, 'Zzben', 'Quill', 'male', '2003-01-01');

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  a := public.create_entrant(men_400, ' Zzada ', 'Newman', 'male', '2003-05-06', 'NG', 'Zz Brand New School');
  insert into r values ('creates the athlete on the organization''s list', (select x.organization_id = org and x.first_name = 'Zzada' and x.created_by = boss and x.user_id is null from public.athletes x where x.id = a));
  insert into r values ('and enters them', exists (select 1 from public.entries e where e.competition_event_id = men_400 and e.athlete_id = a));
  insert into r values ('with a club that was not on the list', (select c.name = 'Zz Brand New School' from public.athletes x join public.clubs c on c.id = x.club_id where x.id = a));
  insert into r values ('staff see who added them', public.athlete_adders(comp) ->> a::text = (select p.full_name from public.profiles p where p.id = boss));
  insert into r values ('someone from a coach has no tag', not exists (select 1 from public.athletes x where x.managed_athlete_id is not null and public.athlete_adders(comp) ? x.id::text));
  begin perform public.create_entrant(men_400, 'zzada', 'NEWMAN', 'male', '2003-05-06'); insert into r values ('refuses the same person twice', false);
  exception when check_violation then insert into r values ('refuses the same person twice', sqlerrm = 'already_on_your_list'); end;
  begin perform public.create_entrant(men_400, 'Zzben', 'Quill', 'male', '2003-01-01'); insert into r values ('or someone already on EdgeTime', false);
  exception when check_violation then insert into r values ('or someone already on EdgeTime', sqlerrm = 'already_on_edgetime'); end;
  begin perform public.create_entrant(men_400, 'Zzeve', 'Wrong', 'female', '2003-05-06'); insert into r values ('a woman cannot be created into a men''s event', false);
  exception when check_violation then insert into r values ('a woman cannot be created into a men''s event', sqlerrm = 'wrong_sex_for_event'); end;
  insert into r values ('and nothing is left behind', not exists (select 1 from public.athletes x where x.first_name = 'Zzeve'));
  a := public.create_entrant(men_400, 'Zzno', 'Club', 'male', '2003-05-06');
  insert into r values ('country and club can stay empty', a is not null);
  begin perform public.create_entrant(men_400, 'Zzno', 'Birthday', 'male', null); insert into r values ('the date of birth cannot', false);
  exception when check_violation then insert into r values ('the date of birth cannot', sqlerrm = 'date_of_birth_required'); end;

  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role','authenticated')::text, true);
  begin perform public.create_entrant(men_400, 'Zzout', 'Sider', 'male', '2003-05-06'); insert into r values ('outsiders cannot create', false);
  exception when insufficient_privilege then insert into r values ('outsiders cannot create', true); end;
  insert into r values ('or see who added whom', public.athlete_adders(comp) = '{}');
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
