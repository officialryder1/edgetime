-- Event visibility (migration 20261231000000_event_visibility). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000020a1'),  -- org admin
  ('vw',  '00000000-0000-4000-8000-0000000020a2'),  -- viewer of the meet
  ('out', '00000000-0000-4000-8000-0000000020a3'),  -- no part in it
  ('org', '00000000-0000-4000-8000-0000000020f1'),
  ('c', null), ('e100', null), ('e200', null), ('f100', null), ('f200', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test20.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'vw', 'out');
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Hidden Club', 'hidden-club-20', 'club', (select v from t_ids where k = 'oa'), now());

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;
create function pg_temp.error_of(sql text) returns text language plpgsql as $$
begin
  execute sql;
  return null;
exception when others then
  return sqlerrm;
end $$;

-- A published meet with an official women's 100m and 200m final, one athlete each.
do $$
declare c uuid; x uuid; a uuid; e uuid; r uuid; h uuid; code text;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Hidden Meet', 'hidden-meet-20', 'track_and_field', 'club', '2027-05-01 09:00+01', '2027-05-01 18:00+01', 'published')
  returning id into c;
  perform pg_temp.put('c', c);
  update public.competitions set two_person_approval = false where id = c;
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Ada', 'Hidden', 'female') returning id into a;
  foreach code in array array['100m', '200m'] loop
    insert into public.competition_events (competition_id, event_code, sex) values (c, code, 'women') returning id into x;
    select id into r from public.event_rounds where competition_event_id = x and kind = 'final';
    perform pg_temp.put('e' || replace(code, 'm', ''), x);
    perform pg_temp.put('f' || replace(code, 'm', ''), r);
    insert into public.entries (competition_id, competition_event_id, athlete_id) values (c, x, a) returning id into e;
    perform public.save_start_list(r, 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', e, 'position', 1))));
    select id into h from public.heats where event_round_id = r;
    perform public.save_heat_results(h, 0.5, jsonb_build_array(jsonb_build_object('entry', e, 'status', 'ok', 'mark', case code when '100m' then 11500 else 23500 end)), null);
    insert into public.heat_approvals (event_round_id, heat_id) values (r, h);
  end loop;
  -- Hide the 200m.
  update public.competition_events set hidden = true where id = pg_temp.id('e200');
end $$;
reset role;
insert into public.role_assignments (user_id, role, competition_id) values (pg_temp.id('vw'), 'competition_viewer', pg_temp.id('c'));

do $$
begin
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('the public sees the shown event only',
    (select array_agg(event_code) from public.competition_events where competition_id = pg_temp.id('c')) = array['100m']);
  perform pg_temp.ok('the public does not see the hidden event''s rounds', not exists (select 1 from public.event_rounds where id = pg_temp.id('f200')));
  perform pg_temp.ok('no heats or results of the hidden event', not exists (select 1 from public.public_round_heats(pg_temp.id('f200'))));
  perform pg_temp.ok('the shown event''s heats still come', exists (select 1 from public.public_round_heats(pg_temp.id('f100'))));
  perform pg_temp.ok('round progress leaves the hidden event out',
    (select array_agg(event_round_id) from public.public_round_progress(pg_temp.id('c'))) = array[pg_temp.id('f100')]);
  perform pg_temp.ok('participants leave the hidden event''s entries out',
    (select count(*) from public.public_competition_participants(pg_temp.id('c'))) = 1);
  perform pg_temp.ok('no bests for a hidden round', not exists (select 1 from public.round_bests(pg_temp.id('f200'))));
  perform pg_temp.ok('the public standings do not count the hidden event',
    (select count(*) from public.competition_scoring(pg_temp.id('c'))) = 1);

  perform pg_temp.act_as('vw');
  perform pg_temp.ok('the meet''s staff still see the hidden event and its results',
    (select count(*) from public.competition_events where competition_id = pg_temp.id('c')) = 2
    and exists (select 1 from public.public_round_heats(pg_temp.id('f200')))
    and (select count(*) from public.competition_scoring(pg_temp.id('c'))) = 2);
  perform pg_temp.ok('a viewer cannot change visibility', (select pg_temp.error_of(format(
    'update public.competition_events set hidden = false where id = %L', pg_temp.id('e200')))) is null
    and (select hidden from public.competition_events where id = pg_temp.id('e200')));

  perform pg_temp.act_as('out');
  perform pg_temp.ok('someone with no part in the meet sees it like the public',
    (select count(*) from public.competition_events where competition_id = pg_temp.id('c')) = 1);
end $$;

reset role;
select pg_temp.ok('nobody can ask to enter a hidden event', pg_temp.error_of(format(
  'insert into public.registrations (competition_id, competition_event_id, user_id) values (%L, %L, %L)',
  pg_temp.id('c'), pg_temp.id('e200'), pg_temp.id('out'))) = 'event_hidden');

do $$
begin
  perform pg_temp.act_as('oa');
  update public.competition_events set hidden = false where id = pg_temp.id('e200');
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('shown again, it is public again', exists (select 1 from public.public_round_heats(pg_temp.id('f200'))));
end $$;

reset role;
select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
