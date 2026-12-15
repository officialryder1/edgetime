-- Public results (migration 20261219000000_public_results). Run on dev with execute_sql; everything is rolled back.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000009a1'),
  ('out', '00000000-0000-4000-8000-0000000009a2'),
  ('org', '00000000-0000-4000-8000-0000000009f1'),
  ('c1', null), ('ev', null), ('rH', null), ('cl', null), ('a1', null), ('a2', null), ('a3', null),
  ('e1', null), ('e2', null), ('e3', null), ('h1', null), ('h2', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test9.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'out');

insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Public Club', 'public-club-9', 'club', (select v from t_ids where k = 'oa'), now());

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

-- Setup as the org admin: a draft competition, women's 100m heats (2 heats), three athletes, one with a club and bib.
do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Public Open', 'public-open-t9', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x;
  perform pg_temp.put('ev', x);
  insert into public.event_rounds (competition_event_id, kind, advance_by_place) values (pg_temp.id('ev'), 'heat', 1) returning id into x;
  perform pg_temp.put('rH', x);
  insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Edo Track') returning id into x; perform pg_temp.put('cl', x);
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, club_id)
    values (pg_temp.id('org'), 'Ada', 'A', 'female', '2010-05-01', pg_temp.id('cl')) returning id into x; perform pg_temp.put('a1', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Bisi', 'B', 'female') returning id into x; perform pg_temp.put('a2', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Chi', 'C', 'female') returning id into x; perform pg_temp.put('a3', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ev'), pg_temp.id('a1')) returning id into x; perform pg_temp.put('e1', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ev'), pg_temp.id('a2')) returning id into x; perform pg_temp.put('e2', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ev'), pg_temp.id('a3')) returning id into x; perform pg_temp.put('e3', x);
  insert into public.bibs (competition_id, athlete_id, number) values (pg_temp.id('c1'), pg_temp.id('a1'), 101);
  perform public.save_start_list(pg_temp.id('rH'), 8, jsonb_build_array(
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e1'), 'position', 4), jsonb_build_object('entry', pg_temp.id('e2'), 'position', 5)),
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e3'), 'position', 4))));
  select id into x from public.heats where event_round_id = pg_temp.id('rH') and number = 1; perform pg_temp.put('h1', x);
  select id into x from public.heats where event_round_id = pg_temp.id('rH') and number = 2; perform pg_temp.put('h2', x);
  update public.competitions set two_person_approval = false where id = pg_temp.id('c1');
  perform public.save_heat_results(pg_temp.id('h1'), 0.8, jsonb_build_array(
    jsonb_build_object('entry', pg_temp.id('e1'), 'status', 'ok', 'mark', 11420),
    jsonb_build_object('entry', pg_temp.id('e2'), 'status', 'dnf', 'mark', null)), null);
end $$;

-- A draft is hidden from the public and from other signed-in people, but its organization can preview it.
do $$
begin
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('anon sees nothing of a draft',
    (select count(*) from public.public_round_heats(pg_temp.id('rH'))) = 0
    and (select count(*) from public.public_round_progress(pg_temp.id('c1'))) = 0);
  perform pg_temp.act_as('out');
  perform pg_temp.ok('an outsider sees nothing of a draft', (select count(*) from public.public_round_heats(pg_temp.id('rH'))) = 0);
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('the organization previews its draft', (select count(*) from public.public_round_heats(pg_temp.id('rH'))) = 3);
  update public.competitions set status = 'published' where id = pg_temp.id('c1');
end $$;

-- Published: the public sees start lists and provisional results.
do $$
declare r record;
begin
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('anon sees the whole start list', (select count(*) from public.public_round_heats(pg_temp.id('rH'))) = 3);
  select * into r from public.public_round_heats(pg_temp.id('rH')) where entry_id = pg_temp.id('e1');
  perform pg_temp.ok('a result shows with name, club, bib and heat wind',
    r.first_name = 'Ada' and r.club = 'Edo Track' and r.bib = 101 and r.status = 'ok' and r.mark = 11420
    and r.heat_wind = 0.8 and r.heat_number = 1 and r."position" = 4, row_to_json(r)::text);
  perform pg_temp.ok('provisional until approved', not r.official and not r.corrected);
  perform pg_temp.ok('a status without a mark shows',
    (select status = 'dnf' and mark is null from public.public_round_heats(pg_temp.id('rH')) where entry_id = pg_temp.id('e2')));
  perform pg_temp.ok('an athlete with no result yet has an empty result',
    (select status is null from public.public_round_heats(pg_temp.id('rH')) where entry_id = pg_temp.id('e3')));
  perform pg_temp.ok('progress per round',
    (select heats = 2 and started = 1 and official = 0 from public.public_round_progress(pg_temp.id('c1')) where event_round_id = pg_temp.id('rH')));
  perform pg_temp.ok('anon still cannot read the tables',
    not exists (select 1 from information_schema.role_table_grants
      where grantee = 'anon' and table_schema = 'public' and privilege_type = 'SELECT'
        and table_name in ('athletes', 'entries', 'bibs', 'heats', 'heat_assignments', 'result_revisions', 'current_results', 'heat_approvals')));
end $$;

-- Official, then corrected and approved again.
do $$
begin
  perform pg_temp.act_as('oa');
  insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('official once approved',
    (select bool_and(official and not corrected and official_at is not null) from public.public_round_heats(pg_temp.id('rH')) where heat_id = pg_temp.id('h1')));
  perform pg_temp.ok('progress counts official heats',
    (select official = 1 from public.public_round_progress(pg_temp.id('c1')) where event_round_id = pg_temp.id('rH')));
  perform pg_temp.act_as('oa');
  perform public.save_heat_results(pg_temp.id('h1'), 0.8, jsonb_build_array(
    jsonb_build_object('entry', pg_temp.id('e1'), 'status', 'ok', 'mark', 11400)), 'Photo finish read again');
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('provisional again after a correction, marked as under review',
    (select bool_and(not official and corrected) from public.public_round_heats(pg_temp.id('rH')) where heat_id = pg_temp.id('h1')));
  perform pg_temp.ok('the corrected mark shows',
    (select mark = 11400 from public.public_round_heats(pg_temp.id('rH')) where entry_id = pg_temp.id('e1')));
  perform pg_temp.act_as('oa');
  insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('official and corrected after approving again',
    (select bool_and(official and corrected) from public.public_round_heats(pg_temp.id('rH')) where heat_id = pg_temp.id('h1')));
end $$;

-- A competition of an unverified organization stays hidden even when published.
reset role;
update public.organizations set verified_at = null where id = pg_temp.id('org');
do $$
begin
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('hidden when the organization is not verified', (select count(*) from public.public_round_heats(pg_temp.id('rH'))) = 0);
end $$;

reset role;
select pg_temp.ok('the functions return no private fields',
  not exists (
    select 1 from pg_proc p, unnest(p.proargnames) n
    where p.proname in ('public_round_heats', 'public_round_progress')
      and n in ('date_of_birth', 'sex', 'created_by', 'reason', 'note', 'approved_by', 'email')));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
