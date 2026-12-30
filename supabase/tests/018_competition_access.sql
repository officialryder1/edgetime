-- Per-competition access (migrations 20261229000000/000100). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000018a1'),  -- org admin
  ('mgr', '00000000-0000-4000-8000-0000000018a2'),  -- competition manager
  ('off', '00000000-0000-4000-8000-0000000018a3'),  -- results official
  ('ref', '00000000-0000-4000-8000-0000000018a4'),  -- referee
  ('vw',  '00000000-0000-4000-8000-0000000018a5'),  -- viewer
  ('out', '00000000-0000-4000-8000-0000000018a6'),  -- no part in the competition
  ('new', '00000000-0000-4000-8000-0000000018a7'),  -- invited by link
  ('org', '00000000-0000-4000-8000-0000000018f1'),
  ('c', null), ('c2', null), ('ev', null), ('r', null), ('h', null), ('e', null),
  ('club', null), ('a1', null), ('a2', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test18.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'mgr', 'off', 'ref', 'vw', 'out', 'new');
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Access Club', 'access-club-18', 'club', (select v from t_ids where k = 'oa'), now());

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
-- Runs a statement and says whether it was refused.
create function pg_temp.refused(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;

-- A draft competition with one entered athlete in a timed heat; a second competition the staff have no part in.
do $$
declare x uuid;
begin
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Access Meet', 'access-meet-18', 'track_and_field', 'club', '2027-05-01 09:00+01', '2027-05-01 18:00+01')
  returning id into x; perform pg_temp.put('c', x);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Other Meet', 'other-meet-18', 'track_and_field', 'club', '2027-06-01 09:00+01', '2027-06-01 18:00+01')
  returning id into x; perform pg_temp.put('c2', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c'), '100m', 'women') returning id into x;
  perform pg_temp.put('ev', x);
  perform pg_temp.put('r', (select id from public.event_rounds where competition_event_id = x and kind = 'final'));
  insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Access Sprinters') returning id into x;
  perform pg_temp.put('club', x);
  insert into public.athletes (organization_id, first_name, last_name, sex, club_id)
  values (pg_temp.id('org'), 'Ada', 'Entered', 'female', pg_temp.id('club')) returning id into x; perform pg_temp.put('a1', x);
  insert into public.athletes (organization_id, first_name, last_name, sex)
  values (pg_temp.id('org'), 'Bea', 'Registry', 'female') returning id into x; perform pg_temp.put('a2', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id)
  values (pg_temp.id('c'), pg_temp.id('ev'), pg_temp.id('a1')) returning id into x; perform pg_temp.put('e', x);
  insert into public.role_assignments (user_id, role, competition_id) values
    (pg_temp.id('mgr'), 'competition_manager', pg_temp.id('c')),
    (pg_temp.id('off'), 'results_official', pg_temp.id('c')),
    (pg_temp.id('ref'), 'referee', pg_temp.id('c')),
    (pg_temp.id('vw'), 'competition_viewer', pg_temp.id('c'));
end $$;

do $$
begin
  perform pg_temp.act_as('oa');
  perform public.save_start_list(pg_temp.id('r'), 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e'), 'position', 1))));
  perform pg_temp.put('h', (select id from public.heats where event_round_id = pg_temp.id('r')));
end $$;

-- Viewer: sees the meet, changes nothing.
do $$
begin
  perform pg_temp.act_as('vw');
  perform pg_temp.ok('viewer sees the draft competition', exists (select 1 from public.competitions where id = pg_temp.id('c')));
  perform pg_temp.ok('viewer does not see another competition of the organization', not exists (select 1 from public.competitions where id = pg_temp.id('c2')));
  perform pg_temp.ok('viewer sees events and rounds', exists (select 1 from public.event_rounds where id = pg_temp.id('r')));
  perform pg_temp.ok('viewer sees entries', exists (select 1 from public.entries where id = pg_temp.id('e')));
  perform pg_temp.ok('viewer sees the entered athlete and its club',
    exists (select 1 from public.athletes where id = pg_temp.id('a1')) and exists (select 1 from public.clubs where id = pg_temp.id('club')));
  perform pg_temp.ok('viewer does not see registry athletes outside the meet', not exists (select 1 from public.athletes where id = pg_temp.id('a2')));
  perform pg_temp.ok('viewer sees heats and lanes',
    exists (select 1 from public.heats where id = pg_temp.id('h')) and exists (select 1 from public.heat_assignments where heat_id = pg_temp.id('h')));
  perform pg_temp.ok('viewer cannot add an entry', pg_temp.refused(format(
    'insert into public.entries (competition_id, competition_event_id, athlete_id) values (%L, %L, %L)', pg_temp.id('c'), pg_temp.id('ev'), pg_temp.id('a2'))));
  perform pg_temp.ok('viewer cannot enter results', pg_temp.refused(format(
    'select public.save_heat_results(%L, null, %L::jsonb, null)', pg_temp.id('h'), jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e'), 'status', 'ok', 'mark', 11500)))));
  perform pg_temp.ok('viewer cannot grant a role', pg_temp.refused(format(
    'insert into public.role_assignments (user_id, role, competition_id) values (%L, ''competition_viewer'', %L)', pg_temp.id('out'), pg_temp.id('c'))));
  perform pg_temp.ok('viewer does not see who else has access', (select count(*) from public.role_assignments where competition_id = pg_temp.id('c')) = 1);
end $$;

-- Results official enters but does not approve; referee approves.
do $$
begin
  perform pg_temp.act_as('off');
  perform pg_temp.ok('official enters results', not pg_temp.refused(format(
    'select public.save_heat_results(%L, 0.5, %L::jsonb, null)', pg_temp.id('h'), jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e'), 'status', 'ok', 'mark', 11500)))));
  perform pg_temp.ok('official cannot approve', pg_temp.refused(format(
    'insert into public.heat_approvals (event_round_id, heat_id) values (%L, %L)', pg_temp.id('r'), pg_temp.id('h'))));
  perform public.first_approve_heat(pg_temp.id('h'));
  perform pg_temp.ok('official cannot change the start list', pg_temp.refused(format(
    'select public.save_start_list(%L, 8, ''[[]]''::jsonb)', pg_temp.id('r'))));
  perform pg_temp.act_as('ref');
  perform pg_temp.ok('referee approves (two people: the official entered)', not pg_temp.refused(format(
    'insert into public.heat_approvals (event_round_id, heat_id) values (%L, %L)', pg_temp.id('r'), pg_temp.id('h'))));
  perform pg_temp.act_as('vw');
  perform pg_temp.ok('viewer sees the results and the approval',
    exists (select 1 from public.result_revisions where heat_id = pg_temp.id('h')) and exists (select 1 from public.heat_approvals where heat_id = pg_temp.id('h')));
end $$;

-- Granting.
do $$
begin
  perform pg_temp.act_as('mgr');
  perform pg_temp.ok('manager does not see who else has access or their names',
    (select count(*) from public.role_assignments where competition_id = pg_temp.id('c')) = 1
    and (select count(*) from public.profiles where id in (pg_temp.id('off'), pg_temp.id('ref'), pg_temp.id('vw'))) = 0);
  perform pg_temp.ok('manager cannot grant viewer', pg_temp.refused(format(
    'insert into public.role_assignments (user_id, role, competition_id) values (%L, ''competition_viewer'', %L)', pg_temp.id('out'), pg_temp.id('c'))));
  perform pg_temp.ok('manager cannot grant manager', pg_temp.refused(format(
    'insert into public.role_assignments (user_id, role, competition_id) values (%L, ''competition_manager'', %L)', pg_temp.id('out'), pg_temp.id('c'))));
  perform pg_temp.ok('manager cannot grant on another competition', pg_temp.refused(format(
    'insert into public.role_assignments (user_id, role, competition_id) values (%L, ''competition_viewer'', %L)', pg_temp.id('out'), pg_temp.id('c2'))));
  delete from public.role_assignments where user_id = pg_temp.id('vw') and competition_id = pg_temp.id('c');
  reset role;
  perform pg_temp.ok('manager cannot remove a viewer', exists (select 1 from public.role_assignments where user_id = pg_temp.id('vw')));
  perform pg_temp.act_as('mgr');
  delete from public.role_assignments where user_id = pg_temp.id('mgr') and competition_id = pg_temp.id('c');
  perform pg_temp.ok('manager cannot remove a manager (themselves)', exists (select 1 from public.role_assignments where user_id = pg_temp.id('mgr')));

  perform pg_temp.act_as('off');
  delete from public.role_assignments where user_id = pg_temp.id('vw');
  reset role;
  perform pg_temp.ok('official cannot remove anyone', exists (select 1 from public.role_assignments where user_id = pg_temp.id('vw')));

  perform pg_temp.act_as('oa');
  perform pg_temp.ok('org admin grants manager', not pg_temp.refused(format(
    'insert into public.role_assignments (user_id, role, competition_id) values (%L, ''competition_manager'', %L)', pg_temp.id('out'), pg_temp.id('c'))));
  perform pg_temp.ok('nobody grants an organization role on a competition', pg_temp.refused(format(
    'insert into public.role_assignments (user_id, role, competition_id) values (%L, ''coach'', %L)', pg_temp.id('new'), pg_temp.id('c'))));
end $$;

-- Invitations.
do $$
declare x uuid; p record;
begin
  perform pg_temp.act_as('mgr');
  perform pg_temp.ok('manager cannot invite a referee', pg_temp.refused(format(
    'insert into public.invitations (organization_id, competition_id, email, role, token_hash) values (%L, %L, ''x@test18.edgetime.invalid'', ''referee'', %L)',
    pg_temp.id('org'), pg_temp.id('c'), encode(extensions.digest('tok18r', 'sha256'), 'hex'))));
  perform pg_temp.ok('manager cannot invite a manager', pg_temp.refused(format(
    'insert into public.invitations (organization_id, competition_id, email, role, token_hash) values (%L, %L, ''x@test18.edgetime.invalid'', ''competition_manager'', %L)',
    pg_temp.id('org'), pg_temp.id('c'), encode(extensions.digest('tok18m', 'sha256'), 'hex'))));
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('an organization role cannot be offered on a competition', pg_temp.refused(format(
    'insert into public.invitations (organization_id, competition_id, email, role, token_hash) values (%L, %L, ''x@test18.edgetime.invalid'', ''coach'', %L)',
    pg_temp.id('org'), pg_temp.id('c'), encode(extensions.digest('tok18c', 'sha256'), 'hex'))));
  -- organization_id is deliberately wrong: the trigger replaces it with the competition's own.
  insert into public.invitations (organization_id, competition_id, email, role, token_hash)
  values (gen_random_uuid(), pg_temp.id('c'), 'new@test18.edgetime.invalid', 'referee', encode(extensions.digest('tok18', 'sha256'), 'hex'));
  perform pg_temp.ok('org admin invites a referee; the invitation names the competition''s organization',
    (select organization_id from public.invitations where competition_id = pg_temp.id('c')) = pg_temp.id('org'));

  select * into p from public.invitation_preview('tok18');
  perform pg_temp.ok('preview names the competition', p.competition_name = 'Access Meet' and p.competition_id = pg_temp.id('c'), row_to_json(p)::text);

  perform pg_temp.act_as('vw');
  perform pg_temp.ok('viewer does not see invitations', not exists (select 1 from public.invitations where competition_id = pg_temp.id('c')));

  perform pg_temp.act_as('new');
  x := public.accept_invitation('tok18');
  perform pg_temp.ok('accepting returns the competition', x = pg_temp.id('c'));
  perform pg_temp.ok('accepting grants the role on the competition',
    exists (select 1 from public.role_assignments where user_id = pg_temp.id('new') and role = 'referee' and competition_id = pg_temp.id('c') and organization_id is null));
  perform pg_temp.ok('the new referee sees the meet', exists (select 1 from public.competitions where id = pg_temp.id('c')));
end $$;

reset role;
select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
