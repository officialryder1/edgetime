-- Public participants list (migration 20261226000000). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000016a1'),  -- org admin
  ('st',  '00000000-0000-4000-8000-0000000016a2'),  -- stranger
  ('org', '00000000-0000-4000-8000-0000000016f1'),
  ('pub', null), ('drf', null), ('e100', null), ('rly', null), ('d100', null),
  ('a1', null), ('a2', null), ('w1', null), ('w2', null), ('w3', null), ('w4', null),
  ('team', null), ('gone', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test16.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'st');
insert into public.organizations (id, name, slug, kind, created_by, verified_at)
values ((select v from t_ids where k = 'org'), 'Open Club', 'open-club-16', 'club', (select v from t_ids where k = 'oa'), now());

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
create function pg_temp.athlete(k text, first text, sex public.athlete_sex) returns void language plpgsql as $$
declare x uuid;
begin
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth)
  values (pg_temp.id('org'), first, 'Runner', sex, '2008-01-01') returning id into x;
  perform pg_temp.put(k, x);
end $$;

do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Open Meet', 'open-meet-t16', 'track_and_field', 'club', now() + interval '30 days', now() + interval '30 days 8 hours', 'published')
  returning id into x; perform pg_temp.put('pub', x);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Draft Meet', 'draft-meet-t16', 'track_and_field', 'club', now() + interval '40 days', now() + interval '40 days 8 hours', 'draft')
  returning id into x; perform pg_temp.put('drf', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('pub'), '100m', 'women') returning id into x; perform pg_temp.put('e100', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('pub'), '4x100m', 'women') returning id into x; perform pg_temp.put('rly', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('drf'), '100m', 'women') returning id into x; perform pg_temp.put('d100', x);
  perform pg_temp.athlete('a1', 'Ada', 'female');
  perform pg_temp.athlete('a2', 'Bisi', 'female');
  perform pg_temp.athlete('w1', 'Chi', 'female');
  perform pg_temp.athlete('w2', 'Dayo', 'female');
  perform pg_temp.athlete('w3', 'Efe', 'female');
  perform pg_temp.athlete('w4', 'Funmi', 'female');
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('pub'), pg_temp.id('e100'), pg_temp.id('a1'));
  insert into public.entries (competition_id, competition_event_id, athlete_id, status) values (pg_temp.id('pub'), pg_temp.id('e100'), pg_temp.id('a2'), 'scratched');
  insert into public.entries (competition_id, competition_event_id, team_name) values (pg_temp.id('pub'), pg_temp.id('rly'), 'Open Club A') returning id into x; perform pg_temp.put('team', x);
  perform public.save_relay_members(pg_temp.id('team'), array[pg_temp.id('w1'), pg_temp.id('w2'), pg_temp.id('w3'), pg_temp.id('w4')]);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('drf'), pg_temp.id('d100'), pg_temp.id('a1'));
  insert into public.bibs (competition_id, athlete_id, number) values (pg_temp.id('pub'), pg_temp.id('a1'), 101);
end $$;

reset role;
-- A signed-out visitor: no login left over from the steps above.
select set_config('request.jwt.claims', '', true);
set local role anon;
select pg_temp.ok('visitors see everyone entered in a published competition',
  (select count(*) from public.public_competition_participants((select v from t_ids where k = 'pub'))) = 3);
select pg_temp.ok('with bib numbers',
  (select bib = 101 from public.public_competition_participants((select v from t_ids where k = 'pub')) where first_name = 'Ada'));
select pg_temp.ok('scratched entries are marked',
  (select scratched from public.public_competition_participants((select v from t_ids where k = 'pub')) where first_name = 'Bisi'));
select pg_temp.ok('a relay team shows its four runners',
  (select team_name = 'Open Club A' and runners = 'Chi Runner, Dayo Runner, Efe Runner, Funmi Runner' and athlete_id is null
   from public.public_competition_participants((select v from t_ids where k = 'pub')) where team_name is not null));
select pg_temp.ok('visitors see nothing of a draft',
  (select count(*) from public.public_competition_participants((select v from t_ids where k = 'drf'))) = 0);
reset role;

do $$
begin
  perform pg_temp.act_as('st');
  perform pg_temp.ok('signed-in strangers see nothing of a draft either',
    (select count(*) from public.public_competition_participants(pg_temp.id('drf'))) = 0);
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('the organizer previews their own draft',
    (select count(*) from public.public_competition_participants(pg_temp.id('drf'))) = 1);
end $$;

reset role;
select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
