-- Creating a club from the entries page (20270312000000_create_club). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (9). Uses the dev Benin Open, its men's 400m and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; boss uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  men_400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c'; org uuid; a uuid; n text; outsider uuid := gen_random_uuid();
begin
  select c.organization_id into org from public.competitions c where c.id = comp;
  insert into auth.users (id, email, aud, role) values (outsider, 'zz-outsider@example.test', 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.create_club(comp, ' Zz  Made Club ', 'GH', 'ZZMC', 'Accra');
  insert into r values ('returns the tidy name', n = 'Zz Made Club');
  insert into r values ('keeps every detail', exists (select 1 from public.clubs c where c.organization_id = org and c.name = n and c.short_name = 'ZZMC' and c.country_code = 'GH' and c.city = 'Accra'));
  insert into r values ('and is on the shared list', exists (select 1 from public.club_directory d where d.name = n));
  insert into r values ('another spelling gives the same club', public.create_club(comp, 'ZZ MADE CLUB', 'NG') = n);
  insert into r values ('and leaves its details', (select count(*) = 1 and min(c.city) = 'Accra' from public.clubs c where c.organization_id = org and lower(c.name) = 'zz made club'));
  a := public.create_entrant(men_400, 'Zzada', 'Newman', 'male', '2003-05-06', 'NG', n);
  insert into r values ('an athlete can be created in it', (select c.city = 'Accra' from public.athletes x join public.clubs c on c.id = x.club_id where x.id = a));
  begin perform public.create_club(comp, 'Unattached', 'NG'); insert into r values ('unattached is not a club', false);
  exception when check_violation then insert into r values ('unattached is not a club', true); end;

  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role','authenticated')::text, true);
  begin perform public.create_club(comp, 'Zz Outsider Club', 'NG'); insert into r values ('outsiders cannot create one', false);
  exception when insufficient_privilege then insert into r values ('outsiders cannot create one', true); end;
  insert into r values ('and nothing is left behind', not exists (select 1 from public.club_directory d where d.name = 'Zz Outsider Club'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
