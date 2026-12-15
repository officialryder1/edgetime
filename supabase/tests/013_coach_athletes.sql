-- Coaches' athletes, countries and banners (migration 20261223000000). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000013a1'),  -- org admin
  ('co',  '00000000-0000-4000-8000-0000000013a2'),  -- coach (own profile: man, 1980)
  ('ot',  '00000000-0000-4000-8000-0000000013a3'),  -- another coach
  ('org', '00000000-0000-4000-8000-0000000013f1'),
  ('c1', null), ('ev1', null), ('ev2', null), ('evM', null), ('club', null), ('kid', null), ('kid2', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test13.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'co', 'ot');
insert into public.organizations (id, name, slug, kind, created_by, verified_at)
values ((select v from t_ids where k = 'org'), 'Coach Test Club', 'coach-test-club-13', 'club', (select v from t_ids where k = 'oa'), now());

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;
create function pg_temp.err(sql text) returns text language plpgsql as $$
begin execute sql; return null; exception when others then return sqlerrm; end $$;

do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Schools Meet', 'schools-meet-t13', 'track_and_field', 'club', now() + interval '30 days', now() + interval '30 days 8 hours', 'published')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x; perform pg_temp.put('ev1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '200m', 'women') returning id into x; perform pg_temp.put('ev2', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'men') returning id into x; perform pg_temp.put('evM', x);
  insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Kings College') returning id into x; perform pg_temp.put('club', x);

  perform pg_temp.act_as('co');
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version, country_code)
  values (pg_temp.id('co'), 'Coach', 'Bello', '1980-02-02', 'male', 'demo-2026-12', 'NG');
  insert into public.managed_athletes (first_name, last_name, date_of_birth, sex, club, country_code)
  values ('Ama', 'Mensah', '2009-03-03', 'female', 'kings college', 'GH') returning id into x; perform pg_temp.put('kid', x);
  insert into public.managed_athletes (first_name, last_name, date_of_birth, sex)
  values ('Tobi', 'Ade', '2010-04-04', 'female') returning id into x; perform pg_temp.put('kid2', x);

  perform pg_temp.act_as('ot');
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version)
  values (pg_temp.id('ot'), 'Other', 'Coach', '1985-01-01', 'female', 'demo-2026-12');
end $$;

do $$
declare n int; e text; r uuid; ath record;
begin
  perform pg_temp.act_as('co');
  perform pg_temp.ok('a coach sees their own athletes', (select count(*) from public.managed_athletes) = 2);
  perform pg_temp.ok('athletes default to Nigeria',
    (select country_code = 'NG' from public.managed_athletes where id = pg_temp.id('kid2')));
  e := pg_temp.err(format('insert into public.managed_athletes (manager_id, first_name, last_name, date_of_birth, sex) values (%L, %L, %L, %L, %L)',
    pg_temp.id('ot'), 'X', 'Y', '2010-01-01', 'female'));
  perform pg_temp.ok('a coach cannot add athletes under someone else', e like 'permission denied%', e);

  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('ev1'), pg_temp.id('ev2')], pg_temp.id('kid')) into n;
  perform pg_temp.ok('a coach enters their athlete', n = 2, n::text);
  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('ev1')], pg_temp.id('kid2')) into n;
  perform pg_temp.ok('two athletes of one coach can enter the same event', n = 1, n::text);
  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('ev1')], pg_temp.id('kid2')) into n;
  perform pg_temp.ok('asking twice for the same athlete adds nothing', n = 0, n::text);
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[], %L)', pg_temp.id('c1'), pg_temp.id('evM'), pg_temp.id('kid')));
  perform pg_temp.ok('the athlete''s own sex decides, not the coach''s', e = 'wrong_sex_for_event', e);
  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('evM')]) into n;
  perform pg_temp.ok('the coach can still enter themselves', n = 1, n::text);

  e := pg_temp.err(format('update public.managed_athletes set date_of_birth = %L where id = %L', '2008-01-01', pg_temp.id('kid')));
  perform pg_temp.ok('an entered athlete''s birth date is locked', e = 'details_locked', e);
  update public.managed_athletes set club = 'Kings College' where id = pg_temp.id('kid');
  perform pg_temp.ok('their club can still change', true);
  delete from public.managed_athletes where id = pg_temp.id('kid');
  get diagnostics n = row_count;
  perform pg_temp.ok('an athlete with open requests cannot be removed', n = 0, n::text);

  perform pg_temp.act_as('ot');
  perform pg_temp.ok('other accounts do not see a coach''s athletes', (select count(*) from public.managed_athletes) = 0);
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[], %L)', pg_temp.id('c1'), pg_temp.id('ev1'), pg_temp.id('kid')));
  perform pg_temp.ok('nobody enters another coach''s athlete', e = 'athlete_not_yours', e);

  perform pg_temp.act_as('oa');
  perform pg_temp.ok('the organizer sees the entered athletes', (select count(*) from public.managed_athletes) = 2);
  perform pg_temp.ok('the organizer sees the coach''s own profile only for the coach''s own request',
    (select count(*) from public.athlete_profiles) = 1);
  select id into r from public.registrations where managed_athlete_id = pg_temp.id('kid') and competition_event_id = pg_temp.id('ev1');
  perform public.decide_registration(r, true);
  select id into r from public.registrations where managed_athlete_id = pg_temp.id('kid') and competition_event_id = pg_temp.id('ev2');
  perform public.decide_registration(r, true);
  select count(*) as n, min(a.country_code) as cc, bool_and(a.club_id = pg_temp.id('club')) as club, bool_and(a.user_id is null) as nouser
    into ath from public.athletes a where a.managed_athlete_id = pg_temp.id('kid');
  perform pg_temp.ok('accepting creates one registry athlete with country and club', ath.n = 1 and ath.cc = 'GH' and ath.club and ath.nouser,
    ath.n || ' ' || ath.cc);
  select count(*) into n from public.entries e join public.athletes a on a.id = e.athlete_id where a.managed_athlete_id = pg_temp.id('kid');
  perform pg_temp.ok('both events become entries', n = 2, n::text);
  select id into r from public.registrations where user_id = pg_temp.id('co') and managed_athlete_id is null;
  perform public.decide_registration(r, true);
  perform pg_temp.ok('the coach''s own entry is a separate athlete',
    (select count(*) from public.athletes where organization_id = pg_temp.id('org')) = 2);

  perform pg_temp.act_as('co');
  e := pg_temp.err(format('update public.athlete_profiles set first_name = %L where user_id = %L', 'Coachy', pg_temp.id('co')));
  perform pg_temp.ok('the coach''s own accepted request locks the coach''s details', e = 'details_locked', e);
end $$;

-- The coach's details are locked only by the coach's own requests, not by their athletes'.
do $$
begin
  perform pg_temp.act_as('ot');
  insert into public.managed_athletes (first_name, last_name, date_of_birth, sex) values ('Kemi', 'Ola', '2011-05-05', 'female');
  perform public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('ev1')], (select id from public.managed_athletes limit 1));
  update public.athlete_profiles set first_name = 'Changed' where user_id = pg_temp.id('ot');
  perform pg_temp.ok('an athlete''s request does not lock the coach''s own details', true);
end $$;

-- Banners: only under the competition's own folder, written only by its managers.
do $$
declare e text;
begin
  perform pg_temp.act_as('oa');
  e := pg_temp.err(format('update public.competitions set banner_path = %L where id = %L', '00000000-0000-4000-8000-000000000000/x.webp', pg_temp.id('c1')));
  perform pg_temp.ok('a banner must sit under the competition''s own folder', e like '%check constraint%', e);
  update public.competitions set banner_path = pg_temp.id('c1')::text || '/b.webp' where id = pg_temp.id('c1');
  perform pg_temp.ok('a manager sets the banner', true);
  insert into storage.objects (bucket_id, name) values ('competition-banners', pg_temp.id('c1')::text || '/b.webp');
  perform pg_temp.ok('a manager uploads a banner file', true);

  perform pg_temp.act_as('co');
  e := pg_temp.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'competition-banners', pg_temp.id('c1')::text || '/evil.webp'));
  perform pg_temp.ok('others cannot upload banners', e like '%row-level security%', e);
end $$;

reset role;
select pg_temp.ok('signed-out visitors have no access',
  not has_table_privilege('anon', 'public.managed_athletes', 'select')
  and not has_function_privilege('anon', 'public.register_for_events(uuid, uuid[], uuid)', 'execute'));
select pg_temp.ok('banners are public', (select public from storage.buckets where id = 'competition-banners'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
