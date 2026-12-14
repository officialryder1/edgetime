-- Start lists (migration 20261217000000_start_lists). Run on dev with execute_sql; everything is rolled back.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000007a1'),
  ('co',  '00000000-0000-4000-8000-0000000007a3'),
  ('out', '00000000-0000-4000-8000-0000000007a4'),
  ('org', '00000000-0000-4000-8000-0000000007f1'),
  ('c1', null), ('evW', null), ('evM', null), ('rW', null), ('rM', null), ('rH', null),
  ('a1', null), ('a2', null), ('a3', null), ('m1', null),
  ('e1', null), ('e2', null), ('e3', null), ('eM', null),
  ('h1', null), ('h2', null), ('hM', null), ('x1', null), ('x2', null), ('x3', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test7.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'co', 'out');

insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Start List Club', 'start-list-club-7', 'club', (select v from t_ids where k = 'oa'), now());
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
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;

-- Setup as the org admin: a competition, women's and men's 100m (each gets a final), heats for the women.
do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Start List Open', 'start-list-open-t7', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x;
  perform pg_temp.put('evW', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'men') returning id into x;
  perform pg_temp.put('evM', x);
  select id into x from public.event_rounds where competition_event_id = pg_temp.id('evW') and kind = 'final'; perform pg_temp.put('rW', x);
  select id into x from public.event_rounds where competition_event_id = pg_temp.id('evM') and kind = 'final'; perform pg_temp.put('rM', x);
  insert into public.event_rounds (competition_event_id, kind, advance_by_place) values (pg_temp.id('evW'), 'heat', 2) returning id into x;
  perform pg_temp.put('rH', x);

  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Ada', 'A', 'female') returning id into x; perform pg_temp.put('a1', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Bisi', 'B', 'female') returning id into x; perform pg_temp.put('a2', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Chi', 'C', 'female') returning id into x; perform pg_temp.put('a3', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Dayo', 'D', 'male') returning id into x; perform pg_temp.put('m1', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('a1')) returning id into x; perform pg_temp.put('e1', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('a2')) returning id into x; perform pg_temp.put('e2', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('a3')) returning id into x; perform pg_temp.put('e3', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('evM'), pg_temp.id('m1')) returning id into x; perform pg_temp.put('eM', x);
end $$;

do $$
declare n int; err text; x uuid;
begin
  perform pg_temp.act_as('oa');
  select public.save_start_list(pg_temp.id('rH'), 8, jsonb_build_array(
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e1'), 'position', 4), jsonb_build_object('entry', pg_temp.id('e3'), 'position', 5)),
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e2'), 'position', 4))
  )) into n;
  perform pg_temp.ok('manager saves a start list of two heats', n = 3, n::text);
  select id into x from public.heats where event_round_id = pg_temp.id('rH') and number = 1; perform pg_temp.put('h1', x);
  select id into x from public.heats where event_round_id = pg_temp.id('rH') and number = 2; perform pg_temp.put('h2', x);
  select id into x from public.heat_assignments where entry_id = pg_temp.id('e1') and event_round_id = pg_temp.id('rH'); perform pg_temp.put('x1', x);
  select id into x from public.heat_assignments where entry_id = pg_temp.id('e2') and event_round_id = pg_temp.id('rH'); perform pg_temp.put('x2', x);
  select id into x from public.heat_assignments where entry_id = pg_temp.id('e3') and event_round_id = pg_temp.id('rH'); perform pg_temp.put('x3', x);

  perform public.move_start_list_place(pg_temp.id('x1'), pg_temp.id('h2'), 4);
  select count(*) into n from public.heat_assignments
  where (id = pg_temp.id('x1') and heat_id = pg_temp.id('h2') and position = 4)
     or (id = pg_temp.id('x2') and heat_id = pg_temp.id('h1') and position = 4);
  perform pg_temp.ok('moving into a taken place swaps the two athletes', n = 2, n::text);

  perform public.move_start_list_place(pg_temp.id('x3'), pg_temp.id('h1'), 6);
  select position into n from public.heat_assignments where id = pg_temp.id('x3');
  perform pg_temp.ok('moving into a free lane just moves', n = 6, n::text);

  err := null;
  begin perform public.move_start_list_place(pg_temp.id('x3'), pg_temp.id('h1'), 9);
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('a lane beyond the heat''s lanes is refused', err = 'no_such_lane', err);

  insert into public.heats (event_round_id, number) values (pg_temp.id('rW'), 1) returning id into x;
  perform pg_temp.put('hM', x);
  err := null;
  begin
    perform public.move_start_list_place(pg_temp.id('x3'), x, 1);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a heat of another round is refused', err = '23503', err);

  err := null;
  begin insert into public.heat_assignments (event_round_id, heat_id, entry_id, position)
    values (pg_temp.id('rH'), pg_temp.id('h1'), pg_temp.id('eM'), 2);
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('an entry of another event is refused', err = 'entry_other_event', err);

  err := null;
  begin insert into public.heat_assignments (event_round_id, heat_id, entry_id, position)
    values (pg_temp.id('rH'), pg_temp.id('h2'), pg_temp.id('e3'), 7);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('an athlete has one place per round', err = '23505', err);

  err := null;
  begin
    insert into public.heat_assignments (event_round_id, heat_id, entry_id, position)
    select pg_temp.id('rW'), h.id, pg_temp.id('e1'), 1 from public.heats h where h.event_round_id = pg_temp.id('rW');
    insert into public.heat_assignments (event_round_id, heat_id, entry_id, position)
    select pg_temp.id('rW'), h.id, pg_temp.id('e2'), 1 from public.heats h where h.event_round_id = pg_temp.id('rW');
    set constraints heat_assignments_unique_position immediate;
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('two athletes cannot share a place', err = '23505', err);
  set constraints heat_assignments_unique_position deferred;

  select public.save_start_list(pg_temp.id('rH'), null, jsonb_build_array(
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e2'), 'position', 1), jsonb_build_object('entry', pg_temp.id('e1'), 'position', 2))
  )) into n;
  select count(*) into n from public.heats where event_round_id = pg_temp.id('rH');
  perform pg_temp.ok('saving again replaces the round''s start list', n = 1, n::text);

  select public.save_start_list(pg_temp.id('rH'), null, '[]'::jsonb) into n;
  select count(*) into n from public.heat_assignments where event_round_id = pg_temp.id('rH');
  perform pg_temp.ok('an empty list clears it', n = 0, n::text);

  perform public.save_start_list(pg_temp.id('rH'), 8, jsonb_build_array(
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e1'), 'position', 3), jsonb_build_object('entry', pg_temp.id('e2'), 'position', 4))));
  delete from public.entries where id = pg_temp.id('e2');
  select count(*) into n from public.heat_assignments where event_round_id = pg_temp.id('rH');
  perform pg_temp.ok('removing an entry takes it off the start list', n = 1, n::text);
end $$;

do $$
declare n int; err text;
begin
  perform pg_temp.act_as('co');
  select count(*) into n from public.heat_assignments where event_round_id = pg_temp.id('rH');
  perform pg_temp.ok('a coach member sees no start lists yet', n = 0, n::text);

  perform pg_temp.act_as('out');
  err := null;
  begin perform public.save_start_list(pg_temp.id('rH'), 8, '[]'::jsonb);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('an outsider cannot save a start list', err = '42501', err);
  err := null;
  begin perform public.move_start_list_place(pg_temp.id('x1'), pg_temp.id('h1'), 1);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('an outsider cannot move athletes', err = '42501', err);
  select count(*) into n from public.heats where event_round_id = pg_temp.id('rH');
  perform pg_temp.ok('an outsider sees no heats', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('anon has no access to start lists',
  not has_table_privilege('anon', 'public.heats', 'select')
  and not has_table_privilege('anon', 'public.heat_assignments', 'select')
  and not has_function_privilege('anon', 'public.save_start_list(uuid, integer, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.move_start_list_place(uuid, uuid, integer)', 'execute'));
select pg_temp.ok('start list changes are audited',
  (select count(*) from public.audit_log where table_name in ('public.heats', 'public.heat_assignments')) >= 10);

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
