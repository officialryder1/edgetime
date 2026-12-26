-- Club and country in the athlete search (20270218000000). Run on dev with execute_sql after 038; it rolls back. Expect passed = total (8).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare boss uuid := gen_random_uuid(); org uuid; m uuid; ev uuid;
begin
  insert into auth.users (id, email) values (boss, boss || '@example.test');
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Find Club', 'zz-find-club-67', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz F', 'zz-f-67', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'men') returning id into ev;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club, country_code) values
    (boss, 'Zzkojo', 'Alpha', 'male', '2003-01-01', 'Zz Hill School', 'GH'),
    (boss, 'Zzkojo', 'Beta', 'male', '2003-01-01', 'Zz Hill School', 'NG'),
    (boss, 'Zzkojo', 'Gamma', 'male', '2003-01-01', 'Zz Lake Club', 'GH'),
    (boss, 'Zzama', 'Delta', 'female', '2003-01-01', 'Zz Hill School', 'GH');
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club) select boss, 'Zzmany', 'Number' || i, 'male', '2003-01-01', 'Zz Big Club' from generate_series(1, 25) i;
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into r values ('a name alone, as before', (select count(*) = 3 from public.search_athletes(ev, 'zzkojo')));
  insert into r values ('name and country', (select array_agg(last_name order by last_name) = '{Alpha,Gamma}' from public.search_athletes(ev, 'zzkojo', p_country => 'GH')));
  insert into r values ('name and club, any case', (select array_agg(last_name order by last_name) = '{Alpha,Beta}' from public.search_athletes(ev, 'zzkojo', 'zz hill school')));
  insert into r values ('all three', (select array_agg(last_name) = '{Alpha}' from public.search_athletes(ev, 'zzkojo', 'Zz Hill School', 'GH')));
  insert into r values ('a club without a name, only who fits the event', (select array_agg(last_name order by last_name) = '{Alpha,Beta}' from public.search_athletes(ev, '', 'Zz Hill School')));
  insert into r values ('part of a club''s name is not the club', not exists (select 1 from public.search_athletes(ev, '', 'Zz Hill')));
  insert into r values ('a country without a name lists nobody', not exists (select 1 from public.search_athletes(ev, '', null, 'GH')) and not exists (select 1 from public.search_athletes(ev, null, ' ', 'GH')));
  insert into r values ('a whole club comes at once', (select count(*) = 25 from public.search_athletes(ev, '', 'Zz Big Club')) and (select count(*) = 20 from public.search_athletes(ev, 'zzmany')));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
