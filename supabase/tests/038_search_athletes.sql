-- Searching every athlete on EdgeTime (20270120000000_search_athletes). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (13). Uses the dev Benin Open (verified organization), its men's 400m and the coach f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  men_400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c'; org uuid; mgr uuid; ben uuid; ada uuid; n integer; a uuid;
begin
  select c.organization_id into org from public.competitions c where c.id = comp;
  select ra.user_id into mgr from public.role_assignments ra where ra.organization_id = org and ra.role = 'org_admin' limit 1;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club)
    values (coach, 'Zzben', 'Quill', 'male', '2003-01-01', 'Zz Hill School') returning id into ben;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club)
    values (coach, 'Zzada', 'Quill', 'female', '2003-01-01', 'Zz Hill School') returning id into ada;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth)
    select coach, 'Zzmany', 'Number' || i, 'male', '2003-01-01' from generate_series(1, 25) i;

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('finds someone who never registered for the meet', (select count(*) = 1 from public.search_athletes(men_400, 'zzben') s where s.value = 'managed:' || ben and s.birth_year = 2003));
  insert into r values ('any order, any case', (select count(*) from public.search_athletes(men_400, ' QUILL  zzb ')) = 1);
  insert into r values ('and by club', (select count(*) from public.search_athletes(men_400, 'zz hill')) = 1);
  insert into r values ('a woman is not offered for a men''s event', not exists (select 1 from public.search_athletes(men_400, 'zzada')));
  insert into r values ('one letter finds nobody', not exists (select 1 from public.search_athletes(men_400, 'z')) and not exists (select 1 from public.search_athletes(men_400, null)));
  insert into r values ('at most 20 at a time', (select count(*) from public.search_athletes(men_400, 'zzmany')) = 20);
  insert into r values ('wildcards are plain text', not exists (select 1 from public.search_athletes(men_400, '%%')));
  n := public.enter_athletes(men_400, '{}', array[ben]);
  reset role;
  select x.id into a from public.athletes x where x.organization_id = org and x.managed_athlete_id = ben;
  insert into r values ('they can be added to the event', n = 1 and exists (select 1 from public.entries e where e.athlete_id = a and e.competition_event_id = men_400));
  insert into r values ('and bring their club', (select c.name = 'Zz Hill School' from public.athletes x join public.clubs c on c.id = x.club_id where x.id = a));

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('once on the organizer''s list they are not offered twice', not exists (select 1 from public.search_athletes(men_400, 'zzben')));
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform * from public.search_athletes(men_400, 'zzada'); insert into r values ('others cannot search', false);
  exception when insufficient_privilege then insert into r values ('others cannot search', true); end;
  reset role;
  update public.organizations set verified_at = null where id = org;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform * from public.search_athletes(men_400, 'zzmany'); insert into r values ('nor an organization that is not verified', false);
  exception when insufficient_privilege then insert into r values ('nor an organization that is not verified', true); end;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  begin perform * from public.search_athletes(men_400, 'zzmany'); insert into r values ('nor visitors', false);
  exception when insufficient_privilege then insert into r values ('nor visitors', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where not ok) failed from r;
rollback;
