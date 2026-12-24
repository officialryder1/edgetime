-- Tests for migration 20261215000100_events_schedule. DEV ONLY; rolls back.
-- Every row of the final result must say pass = true.

begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000000f1'),  -- org admin
  ('co',  '00000000-0000-4000-8000-0000000000f2'),  -- coach (member)
  ('out', '00000000-0000-4000-8000-0000000000f3'),  -- outsider
  ('org', '00000000-0000-4000-8000-0000000000ff'),
  ('c1',  null), ('c2', null), ('ag', null), ('ag2', null), ('ev', null), ('fin', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test5.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'co', 'out');

insert into public.organizations (id, name, slug, kind, created_by, verified_at)
values ((select v from t_ids where k = 'org'), 'Events Test Club', 'events-test-club', 'club', (select v from t_ids where k = 'oa'), now());
insert into public.role_assignments (user_id, role, organization_id)
values ((select v from t_ids where k = 'co'), 'coach', (select v from t_ids where k = 'org'));

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;

do $$
declare n int; err text; x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Events Open', 'events-open-t5', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into x; update t_ids set v = x where k = 'c1';
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Other Meet', 'other-meet-t5', 'road_race', 'club', '2027-04-01 07:00+01', '2027-04-01 12:00+01')
  returning id into x; update t_ids set v = x where k = 'c2';

  insert into public.age_groups (competition_id, name, max_age) values (pg_temp.id('c1'), 'U20', 19) returning id into x;
  update t_ids set v = x where k = 'ag';
  insert into public.age_groups (competition_id, name) values (pg_temp.id('c2'), 'Open') returning id into x;
  update t_ids set v = x where k = 'ag2';
  perform pg_temp.ok('org admin adds age groups', true);

  insert into public.competition_events (competition_id, event_code, sex, age_group_id)
  values (pg_temp.id('c1'), '100m', 'men', pg_temp.id('ag')) returning id into x;
  update t_ids set v = x where k = 'ev';
  select count(*) into n from public.event_rounds where competition_event_id = x and kind = 'final';
  perform pg_temp.ok('new event gets a final automatically', n = 1, n::text);
  select id into x from public.event_rounds where competition_event_id = pg_temp.id('ev') and kind = 'final';
  update t_ids set v = x where k = 'fin';

  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women');
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '4x400m', 'mixed');
  perform pg_temp.ok('open-age event and mixed relay allowed', true);

  err := null;
  begin insert into public.competition_events (competition_id, event_code, sex, age_group_id)
    values (pg_temp.id('c1'), '100m', 'men', pg_temp.id('ag'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('duplicate event refused', err = '23505', err);

  err := null;
  begin insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), 'Pen', 'mixed');
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('combined events are never mixed', err = 'combined_not_mixed', err);

  err := null;
  begin insert into public.competition_events (competition_id, event_code, sex, age_group_id)
    values (pg_temp.id('c1'), '200m', 'men', pg_temp.id('ag2'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('age group from another competition refused', err = 'age_group_mismatch', err);

  insert into public.event_rounds (competition_event_id, kind, starts_at, advance_by_place, advance_by_time)
  values (pg_temp.id('ev'), 'heat', '2027-03-01 10:00+01', 3, 2);
  perform pg_temp.ok('heats with Q3 + q2 added', true);

  err := null;
  begin update public.event_rounds set advance_by_place = 2 where id = pg_temp.id('fin');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a final cannot advance athletes', err = '23514', err);

  update public.event_rounds set starts_at = '2027-03-01 16:00+01' where id = pg_temp.id('fin');
  get diagnostics n = row_count;
  perform pg_temp.ok('org admin schedules the final', n = 1, n::text);

  err := null;
  begin delete from public.age_groups where id = pg_temp.id('ag');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('age group in use cannot be removed', err = '23503', err);

  -- member: sees the draft's events, cannot change them
  perform pg_temp.act_as('co');
  select count(*) into n from public.competition_events where competition_id = pg_temp.id('c1');
  perform pg_temp.ok('member sees draft events', n = 3, n::text);
  update public.event_rounds set starts_at = now() where id = pg_temp.id('fin');
  get diagnostics n = row_count;
  perform pg_temp.ok('member cannot reschedule', n = 0, n::text);
  err := null;
  begin insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), 'HJ', 'women');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('member cannot add events', err = '42501', err);

  -- outsider and public: nothing while it is a draft
  perform pg_temp.act_as('out');
  select count(*) into n from public.event_rounds;
  perform pg_temp.ok('outsider sees no rounds of a draft', n = 0, n::text);
  perform pg_temp.act_as('anon');
  select count(*) into n from public.competition_events;
  perform pg_temp.ok('public sees no events of a draft', n = 0, n::text);
  select count(*) into n from public.event_definitions;
  perform pg_temp.ok('public reads the catalogue', n >= 40, n::text);

  -- published: public sees events and schedule, still cannot write
  perform pg_temp.act_as('oa');
  update public.competitions set status = 'published' where id = pg_temp.id('c1');
  perform pg_temp.act_as('anon');
  select count(*) into n from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id
    where e.competition_id = pg_temp.id('c1');
  perform pg_temp.ok('public sees the schedule once published', n = 4, n::text);

  perform pg_temp.act_as('out');
  delete from public.event_rounds where id = pg_temp.id('fin');
  get diagnostics n = row_count;
  perform pg_temp.ok('outsider cannot delete rounds', n = 0, n::text);

  -- removing an event removes its rounds
  perform pg_temp.act_as('oa');
  delete from public.competition_events where id = pg_temp.id('ev');
  select count(*) into n from public.event_rounds where competition_event_id = pg_temp.id('ev');
  perform pg_temp.ok('removing an event removes its rounds', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('anon cannot write the catalogue or events',
  not has_table_privilege('anon', 'public.event_definitions', 'insert')
  and not has_table_privilege('authenticated', 'public.event_definitions', 'insert')
  and not has_table_privilege('anon', 'public.competition_events', 'insert'));
select pg_temp.ok('changes are audited',
  (select count(*) from public.audit_log where table_name in ('public.competition_events', 'public.event_rounds', 'public.age_groups')) >= 6);

select n, name, pass, detail from t_results order by n;
rollback;
