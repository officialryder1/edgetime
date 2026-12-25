-- Coaches ask to enter relay teams (migration 20261225000000). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000015a1'),  -- org admin
  ('co',  '00000000-0000-4000-8000-0000000015a2'),  -- coach (own profile: man, 1980)
  ('ot',  '00000000-0000-4000-8000-0000000015a3'),  -- another coach
  ('org', '00000000-0000-4000-8000-0000000015f1'),
  ('c1', null), ('rW', null), ('rX', null), ('ind', null),
  ('w1', null), ('w2', null), ('w3', null), ('w4', null), ('w5', null), ('m1', null), ('m2', null), ('old', null), ('theirs', null),
  ('qA', null), ('qB', null), ('qX', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test15.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'co', 'ot');
insert into public.organizations (id, name, slug, kind, created_by, verified_at)
values ((select v from t_ids where k = 'org'), 'Relay Host', 'relay-host-15', 'club', (select v from t_ids where k = 'oa'), now());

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
create function pg_temp.kid(k text, first text, sex public.athlete_sex, born date) returns void language plpgsql as $$
declare x uuid;
begin
  insert into public.managed_athletes (first_name, last_name, date_of_birth, sex) values (first, 'Runner', born, sex) returning id into x;
  perform pg_temp.put(k, x);
end $$;
-- Asks for a team; returns the refusal, or null and keeps the request's id under key q.
create function pg_temp.team(q text, ev text, team text, keys text[]) returns text language plpgsql as $$
declare x uuid;
begin
  select public.register_relay_team(pg_temp.id('c1'), pg_temp.id(ev), team,
    (select array_agg(pg_temp.id(k) order by i) from unnest(keys) with ordinality as u(k, i))) into x;
  if q is not null then perform pg_temp.put(q, x); end if;
  return null;
exception when others then return sqlerrm;
end $$;

do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Relay Carnival', 'relay-carnival-t15', 'track_and_field', 'club', now() + interval '30 days', now() + interval '30 days 8 hours', 'published')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.age_groups (competition_id, name, max_age) values (pg_temp.id('c1'), 'U20', 19) returning id into x;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (pg_temp.id('c1'), '4x100m', 'women', x) returning id into x; perform pg_temp.put('rW', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '4x400m', 'mixed') returning id into x; perform pg_temp.put('rX', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x; perform pg_temp.put('ind', x);

  perform pg_temp.act_as('co');
  insert into storage.objects (bucket_id, name) values ('profile-photos', (select auth.uid())::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version)
  values (pg_temp.id('co'), 'Coach', 'Bello', '1980-02-02', 'male', 'demo-2026-12');
  perform pg_temp.kid('w1', 'Ada', 'female', '2010-05-01');
  perform pg_temp.kid('w2', 'Bisi', 'female', '2010-06-01');
  perform pg_temp.kid('w3', 'Chi', 'female', '2011-01-01');
  perform pg_temp.kid('w4', 'Dayo', 'female', '2011-02-01');
  perform pg_temp.kid('w5', 'Efe', 'female', '2012-03-01');
  perform pg_temp.kid('old', 'Funmi', 'female', '1990-01-01');
  perform pg_temp.kid('m1', 'Gbenga', 'male', '2010-01-01');
  perform pg_temp.kid('m2', 'Hassan', 'male', '2010-02-01');

  perform pg_temp.act_as('ot');
  insert into storage.objects (bucket_id, name) values ('profile-photos', (select auth.uid())::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version)
  values (pg_temp.id('ot'), 'Other', 'Coach', '1985-01-01', 'female', 'demo-2026-12');
  perform pg_temp.kid('theirs', 'Ife', 'female', '2010-01-01');
end $$;

do $$
declare e text;
begin
  perform pg_temp.act_as('co');
  e := pg_temp.team('qA', 'rW', 'Kings A', array['w1', 'w2', 'w3', 'w4', 'w5']);
  perform pg_temp.ok('a coach asks to enter a team with a reserve', e is null
    and (select team_members[5] = pg_temp.id('w5') and status = 'pending' from public.registrations where id = pg_temp.id('qA')), e);
  e := pg_temp.team(null, 'rW', 'Kings B', array['w1', 'w2', 'w3']);
  perform pg_temp.ok('a team needs four runners', e = 'four_to_six_runners', e);
  e := pg_temp.team(null, 'rW', 'Kings B', array['m1', 'm2', 'w1', 'w2']);
  perform pg_temp.ok('runners must fit the relay', e = 'runner_wrong_sex_for_event', e);
  e := pg_temp.team(null, 'rW', 'Kings B', array['old', 'w1', 'w2', 'w3']);
  perform pg_temp.ok('runners must fit the age group', e = 'runner_outside_age_group', e);
  e := pg_temp.team(null, 'rW', 'Kings B', array['w1', 'w1', 'w2', 'w3']);
  perform pg_temp.ok('a runner is picked once', e = 'runner_twice', e);
  e := pg_temp.team(null, 'rW', 'Kings B', array['w5', 'w4', 'w3', 'w2']);
  perform pg_temp.ok('a runner runs for one of the coach''s teams per relay', e = 'already_in_another_team', e);
  e := pg_temp.team(null, 'rW', ' kings a ', array['w1', 'w2', 'w3', 'w4']);
  perform pg_temp.ok('one request per team name', e = 'team_already_asked', e);
  e := pg_temp.team(null, 'rW', 'Kings B', array['theirs', 'w1', 'w2', 'w3']);
  perform pg_temp.ok('only the coach''s own athletes', e = 'athlete_not_yours', e);
  e := pg_temp.team(null, 'ind', 'Kings B', array['w1', 'w2', 'w3', 'w4']);
  perform pg_temp.ok('teams only for relays', e = 'not_a_relay', e);
  e := pg_temp.team(null, 'rX', 'Kings Mixed', array['w1', 'w2', 'w3', 'm1']);
  perform pg_temp.ok('a mixed team runs two women and two men', e = 'mixed_two_each', e);
  e := pg_temp.team('qX', 'rX', 'Kings Mixed', array['w1', 'm1', 'w2', 'm2']);
  perform pg_temp.ok('a mixed team of two and two is accepted for review', e is null, e);
  perform pg_temp.ok('the coach''s own registration is untouched by team requests',
    (select count(*) from public.registrations where managed_athlete_id is null and team_name is null) = 0);

  e := pg_temp.err(format('update public.managed_athletes set last_name = %L where id = %L', 'Changed', pg_temp.id('w3')));
  perform pg_temp.ok('a runner''s details lock while the team waits', e = 'details_locked', e);
  update public.athlete_profiles set last_name = 'Changed' where user_id = pg_temp.id('co');
  perform pg_temp.ok('the coach''s own details stay editable', (select last_name from public.athlete_profiles where user_id = pg_temp.id('co')) = 'Changed');
  delete from public.managed_athletes where id = pg_temp.id('w4');
  perform pg_temp.ok('a runner in a waiting team cannot be removed', exists (select 1 from public.managed_athletes where id = pg_temp.id('w4')));

  perform pg_temp.act_as('oa');
  perform pg_temp.ok('the organizer sees the runners', (select count(*) from public.managed_athletes) = 7);
  perform pg_temp.ok('but not the coach''s own profile', (select count(*) from public.athlete_profiles where user_id = pg_temp.id('co')) = 0);

  perform public.decide_registration(pg_temp.id('qA'), true);
  perform pg_temp.ok('accepting enters the team with its runners in order',
    (select count(*) = 5 and bool_and(m.leg = case a.first_name when 'Ada' then 1 when 'Bisi' then 2 when 'Chi' then 3 when 'Dayo' then 4 else 5 end)
     from public.relay_members m join public.athletes a on a.id = m.athlete_id
     where m.entry_id = (select entry_id from public.registrations where id = pg_temp.id('qA'))));
  perform pg_temp.ok('each runner joins the registry once',
    (select count(*) from public.athletes where organization_id = pg_temp.id('org')) = 5);
  perform pg_temp.act_as('co');
  e := pg_temp.team(null, 'rW', 'Kings A', array['w1', 'w2', 'w3', 'w4']);
  perform pg_temp.ok('an accepted team name cannot be asked again', e = 'team_already_asked', e);

  perform pg_temp.act_as('oa');
  perform public.decide_registration(pg_temp.id('qX'), false, 'Wrong order');
  perform pg_temp.act_as('co');
  e := pg_temp.team('qB', 'rX', 'Kings Mixed', array['m1', 'w1', 'm2', 'w2']);
  perform pg_temp.ok('a declined team can be asked again, replacing the declined request',
    e is null and (select count(*) from public.registrations where team_name = 'Kings Mixed') = 1, e);

  perform pg_temp.act_as('oa');
  insert into public.entries (competition_id, competition_event_id, team_name) values (pg_temp.id('c1'), pg_temp.id('rX'), 'kings mixed');
  e := pg_temp.err(format('select public.decide_registration(%L, true)', pg_temp.id('qB')));
  perform pg_temp.ok('accepting refuses a team name the relay already has', e = 'team_name_taken', e);
  delete from public.entries where team_name = 'kings mixed';
  perform public.decide_registration(pg_temp.id('qB'), true);
  perform pg_temp.ok('a runner in two relays is still one registry athlete',
    (select count(*) from public.athletes where organization_id = pg_temp.id('org')) = 7);
end $$;

reset role;
select pg_temp.ok('signed-out visitors cannot ask for teams',
  not has_function_privilege('anon', 'public.register_relay_team(uuid, uuid, text, uuid[])', 'execute'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
