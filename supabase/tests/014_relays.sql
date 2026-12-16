-- Relay teams (migration 20261224000000). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000014a1'),  -- org admin
  ('st',  '00000000-0000-4000-8000-0000000014a2'),  -- stranger
  ('o2a', '00000000-0000-4000-8000-0000000014a3'),  -- admin of another organization
  ('org', '00000000-0000-4000-8000-0000000014f1'),
  ('org2','00000000-0000-4000-8000-0000000014f2'),
  ('c1', null), ('ag', null), ('rW', null), ('rX', null), ('ind', null),
  ('w1', null), ('w2', null), ('w3', null), ('w4', null), ('w5', null), ('old', null),
  ('m1', null), ('m2', null), ('far', null),
  ('tA', null), ('tB', null), ('tX', null), ('solo', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test14.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'st', 'o2a');
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'),  'Relay Club', 'relay-club-14', 'club', (select v from t_ids where k = 'oa'), now()),
  ((select v from t_ids where k = 'org2'), 'Other Club', 'other-club-14', 'club', (select v from t_ids where k = 'o2a'), now());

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
create function pg_temp.athlete(k text, first text, sex public.athlete_sex, born date, org text default 'org') returns void language plpgsql as $$
declare x uuid;
begin
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth)
  values (pg_temp.id(org), first, 'Runner', sex, born) returning id into x;
  perform pg_temp.put(k, x);
end $$;
create function pg_temp.members(team text, keys text[]) returns text language sql as $$
  select pg_temp.err(format('select public.save_relay_members(%L, %L::uuid[])', pg_temp.id(team),
    (select array_agg(pg_temp.id(k) order by i) from unnest(keys) with ordinality as u(k, i))));
$$;

do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Relay Meet', 'relay-meet-t14', 'track_and_field', 'club', '2027-03-06 08:00+00', '2027-03-06 18:00+00', 'published')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.age_groups (competition_id, name, max_age) values (pg_temp.id('c1'), 'U18', 17) returning id into x; perform pg_temp.put('ag', x);
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (pg_temp.id('c1'), '4x100m', 'women', pg_temp.id('ag')) returning id into x; perform pg_temp.put('rW', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '4x400m', 'mixed') returning id into x; perform pg_temp.put('rX', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x; perform pg_temp.put('ind', x);
  perform pg_temp.athlete('w1', 'Ada', 'female', '2010-05-01');
  perform pg_temp.athlete('w2', 'Bisi', 'female', '2010-06-01');
  perform pg_temp.athlete('w3', 'Chi', 'female', '2011-01-01');
  perform pg_temp.athlete('w4', 'Dayo', 'female', '2011-02-01');
  perform pg_temp.athlete('w5', 'Efe', 'female', '2012-03-01');
  perform pg_temp.athlete('old', 'Funmi', 'female', '2000-01-01');
  perform pg_temp.athlete('m1', 'Gbenga', 'male', '2010-01-01');
  perform pg_temp.athlete('m2', 'Hassan', 'male', '2010-02-01');
  perform pg_temp.act_as('o2a');
  perform pg_temp.athlete('far', 'Ife', 'female', '2010-01-01', 'org2');
end $$;

do $$
declare e text; x uuid; n int;
begin
  perform pg_temp.act_as('oa');
  insert into public.entries (competition_id, competition_event_id, team_name) values (pg_temp.id('c1'), pg_temp.id('rW'), 'Relay Club A') returning id into x; perform pg_temp.put('tA', x);
  perform pg_temp.ok('a manager enters a team in a relay', x is not null);
  insert into public.entries (competition_id, competition_event_id, team_name) values (pg_temp.id('c1'), pg_temp.id('rW'), 'Relay Club B') returning id into x; perform pg_temp.put('tB', x);
  insert into public.entries (competition_id, competition_event_id, team_name) values (pg_temp.id('c1'), pg_temp.id('rX'), 'Relay Club Mixed') returning id into x; perform pg_temp.put('tX', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ind'), pg_temp.id('w1')) returning id into x; perform pg_temp.put('solo', x);

  e := pg_temp.err(format('insert into public.entries (competition_id, competition_event_id, team_name) values (%L, %L, %L)', pg_temp.id('c1'), pg_temp.id('ind'), 'Team'));
  perform pg_temp.ok('teams only enter relays', e = 'teams_only_in_relays', e);
  e := pg_temp.err(format('insert into public.entries (competition_id, competition_event_id, athlete_id) values (%L, %L, %L)', pg_temp.id('c1'), pg_temp.id('rW'), pg_temp.id('w1')));
  perform pg_temp.ok('a single athlete cannot enter a relay', e = 'relays_need_teams', e);
  e := pg_temp.err(format('insert into public.entries (competition_id, competition_event_id, team_name) values (%L, %L, %L)', pg_temp.id('c1'), pg_temp.id('rW'), ' relay club a '));
  perform pg_temp.ok('team names are unique per event, ignoring case and spaces', e like '%entries_team_unique%', e);
  e := pg_temp.err(format('insert into public.entries (competition_id, competition_event_id, athlete_id, team_name) values (%L, %L, %L, %L)', pg_temp.id('c1'), pg_temp.id('ind'), pg_temp.id('w2'), 'Both'));
  perform pg_temp.ok('an entry is an athlete or a team, not both', e like '%entries_athlete_or_team%', e);

  e := pg_temp.members('tA', array['w1', 'w2', 'w3', 'w4', 'w5']);
  perform pg_temp.ok('four legs and a reserve', e is null and (select count(*) from public.relay_members where entry_id = pg_temp.id('tA')) = 5, e);
  perform pg_temp.ok('legs keep their running order',
    (select athlete_id from public.relay_members where entry_id = pg_temp.id('tA') and leg = 3) = pg_temp.id('w3'));
  e := pg_temp.members('tA', array['w1', 'old']);
  perform pg_temp.ok('a refused save leaves the team as it was', e = 'outside_age_group' and (select count(*) from public.relay_members where entry_id = pg_temp.id('tA')) = 5, e);
  e := pg_temp.members('tB', array['m1']);
  perform pg_temp.ok('men cannot run a women''s relay', e = 'wrong_sex_for_event', e);
  e := pg_temp.members('tB', array['old']);
  perform pg_temp.ok('members must fit the age group', e = 'outside_age_group', e);
  e := pg_temp.members('tB', array['w1']);
  perform pg_temp.ok('an athlete runs for one team per event', e = 'already_in_another_team', e);
  e := pg_temp.members('tB', array['far']);
  perform pg_temp.ok('members come from the organization''s own athletes', e = 'athlete_other_organization', e);
  e := pg_temp.members('solo', array['w2']);
  perform pg_temp.ok('a single entry has no members', e = 'not_a_team', e);
  e := pg_temp.members('tA', array['w1', 'w2', 'w3', 'w4', 'w5', 'w5', 'w5']);
  perform pg_temp.ok('at most six members', e = 'too_many_members', e);

  e := pg_temp.members('tX', array['w1', 'w2', 'w3']);
  perform pg_temp.ok('a mixed relay has at most two women among its legs', e = 'mixed_two_each', e);
  e := pg_temp.members('tX', array['w1', 'm1', 'w2', 'm2']);
  perform pg_temp.ok('two women and two men run a mixed relay', e is null, e);
  e := pg_temp.members('tA', array['w1', 'w2']);
  perform pg_temp.ok('saving again replaces the members', e is null and (select count(*) from public.relay_members where entry_id = pg_temp.id('tA')) = 2, e);
  e := pg_temp.members('tA', array['w1', 'w2', 'w3', 'w4']);

  -- A start list and a result: the public board names the team and its runners.
  insert into public.heats (event_round_id, number, lanes)
  select r.id, 1, 8 from public.event_rounds r where r.competition_event_id = pg_temp.id('rW') returning id into x;
  insert into public.heat_assignments (event_round_id, heat_id, entry_id, position)
  select h.event_round_id, h.id, pg_temp.id('tA'), 4 from public.heats h where h.id = x;
  perform pg_temp.ok('a team takes a lane on the start list', true);

  perform pg_temp.act_as('st');
  perform pg_temp.ok('others do not see team members', (select count(*) from public.relay_members) = 0);
  e := pg_temp.members('tB', array['w5']);
  perform pg_temp.ok('others cannot change a team', e is not null and (select count(*) from public.relay_members) = 0, e);
end $$;

reset role;
select pg_temp.ok('the public board shows the team and its four runners',
  (select team_name = 'Relay Club A' and runners = 'Ada Runner, Bisi Runner, Chi Runner, Dayo Runner' and first_name is null
   from public.public_round_heats((select r.id from public.event_rounds r where r.competition_event_id = (select v from t_ids where k = 'rW')))));
select pg_temp.ok('signed-out visitors cannot change teams',
  not has_function_privilege('anon', 'public.save_relay_members(uuid, uuid[])', 'execute')
  and not has_table_privilege('anon', 'public.relay_members', 'select'));

-- Migration 20261227000000: relay runners without an individual entry get a bib too.
do $$
begin
  perform pg_temp.act_as('oa');
  perform public.allocate_bibs(pg_temp.id('c1'), 1, 'name');
  perform pg_temp.ok('bib numbering covers relay-only runners',
    exists (select 1 from public.relay_members where entry_id = pg_temp.id('tA'))
    and not exists (select 1 from public.relay_members rm
                where rm.entry_id = pg_temp.id('tA')
                  and not exists (select 1 from public.bibs b where b.competition_id = pg_temp.id('c1') and b.athlete_id = rm.athlete_id)));
end $$;
reset role;

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
