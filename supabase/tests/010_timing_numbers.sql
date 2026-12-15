-- Timing numbers (migration 20261220000000_timing_numbers). Run on dev with execute_sql; everything is rolled back.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000010a1'),
  ('org', '00000000-0000-4000-8000-0000000010f1'),
  ('c1', null), ('c2', null), ('e1', null), ('e2', null), ('e3', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test10.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k = 'oa';
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Timing Club', 'timing-club-10', 'club', (select v from t_ids where k = 'oa'), now());

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;
create function pg_temp.num(k text) returns integer language sql as $$
  select timing_number from public.competition_events where id = pg_temp.id(k)
$$;

do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Timing Open', 'timing-open-t10', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Timing Second', 'timing-second-t10', 'track_and_field', 'club', '2027-04-01 09:00+01', '2027-04-01 18:00+01')
  returning id into x; perform pg_temp.put('c2', x);

  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x; perform pg_temp.put('e1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'men') returning id into x; perform pg_temp.put('e2', x);
  perform pg_temp.ok('events are numbered 1, 2 in order', pg_temp.num('e1') = 1 and pg_temp.num('e2') = 2);

  delete from public.competition_events where id = pg_temp.id('e2');
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '200m', 'men') returning id into x; perform pg_temp.put('e3', x);
  perform pg_temp.ok('a removed number is not reused', pg_temp.num('e3') = 3, pg_temp.num('e3')::text);

  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c2'), '100m', 'women') returning id into x;
  perform pg_temp.ok('each competition counts from 1', (select timing_number from public.competition_events where id = x) = 1);

  begin
    insert into public.competition_events (competition_id, event_code, sex, timing_number) values (pg_temp.id('c1'), '400m', 'men', 77);
    perform pg_temp.ok('organizers cannot choose a number', false);
  exception when insufficient_privilege then
    perform pg_temp.ok('organizers cannot choose a number', true);
  end;
end $$;

reset role;
update public.competition_events set timing_number = 50 where id = pg_temp.id('e1');
select pg_temp.ok('a number never changes, even for the database owner', pg_temp.num('e1') = 1);
select pg_temp.ok('every event has a number',
  not exists (select 1 from public.competition_events where timing_number is null));
select pg_temp.ok('the counter is out of reach of the API',
  not has_table_privilege('authenticated', 'private.timing_counters', 'select')
  and not has_table_privilege('anon', 'private.timing_counters', 'select'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
