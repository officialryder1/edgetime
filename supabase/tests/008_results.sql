-- Results (migration 20261218000000_results). Run on dev with execute_sql; everything is rolled back.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000008a1'),
  ('ro',  '00000000-0000-4000-8000-0000000008a2'),
  ('rf',  '00000000-0000-4000-8000-0000000008a3'),
  ('co',  '00000000-0000-4000-8000-0000000008a4'),
  ('out', '00000000-0000-4000-8000-0000000008a5'),
  ('org', '00000000-0000-4000-8000-0000000008f1'),
  ('c1', null), ('ev', null), ('rH', null), ('a1', null), ('a2', null), ('a3', null),
  ('e1', null), ('e2', null), ('e3', null), ('h1', null), ('h2', null), ('x1', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test8.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'ro', 'rf', 'co', 'out');

insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Results Club', 'results-club-8', 'club', (select v from t_ids where k = 'oa'), now());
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
create function pg_temp.r(entry text, status text, mark int, wind numeric default null) returns jsonb language sql as $$
  select jsonb_build_object('entry', pg_temp.id(entry), 'status', status, 'mark', mark, 'wind', wind)
$$;

-- Setup as the org admin: women's 100m heats (2 heats), three athletes.
do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Results Open', 'results-open-t8', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (pg_temp.id('c1'), '100m', 'women') returning id into x;
  perform pg_temp.put('ev', x);
  insert into public.event_rounds (competition_event_id, kind, advance_by_place) values (pg_temp.id('ev'), 'heat', 1) returning id into x;
  perform pg_temp.put('rH', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Ada', 'A', 'female') returning id into x; perform pg_temp.put('a1', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Bisi', 'B', 'female') returning id into x; perform pg_temp.put('a2', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Chi', 'C', 'female') returning id into x; perform pg_temp.put('a3', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ev'), pg_temp.id('a1')) returning id into x; perform pg_temp.put('e1', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ev'), pg_temp.id('a2')) returning id into x; perform pg_temp.put('e2', x);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (pg_temp.id('c1'), pg_temp.id('ev'), pg_temp.id('a3')) returning id into x; perform pg_temp.put('e3', x);
  perform public.save_start_list(pg_temp.id('rH'), 8, jsonb_build_array(
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e1'), 'position', 4), jsonb_build_object('entry', pg_temp.id('e2'), 'position', 5)),
    jsonb_build_array(jsonb_build_object('entry', pg_temp.id('e3'), 'position', 4))));
  select id into x from public.heats where event_round_id = pg_temp.id('rH') and number = 1; perform pg_temp.put('h1', x);
  select id into x from public.heats where event_round_id = pg_temp.id('rH') and number = 2; perform pg_temp.put('h2', x);
  select id into x from public.heat_assignments where entry_id = pg_temp.id('e1'); perform pg_temp.put('x1', x);
end $$;

-- Competition roles (as a superuser, as the platform admin UI would).
reset role;
insert into public.role_assignments (user_id, role, competition_id) values
  (pg_temp.id('ro'), 'results_official', pg_temp.id('c1')),
  (pg_temp.id('rf'), 'referee', pg_temp.id('c1'));

-- Who may enter results.
do $$
declare err text; n int;
begin
  perform pg_temp.act_as('out');
  err := null;
  begin perform public.save_heat_results(pg_temp.id('h1'), null, jsonb_build_array(pg_temp.r('e1', 'ok', 11230)), null);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('an outsider cannot enter results', err = '42501', err);

  perform pg_temp.act_as('co');
  err := null;
  begin perform public.save_heat_results(pg_temp.id('h1'), null, jsonb_build_array(pg_temp.r('e1', 'ok', 11230)), null);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a coach cannot enter results', err = '42501', err);

  perform pg_temp.act_as('ro');
  select count(*) into n from public.heat_assignments where heat_id = pg_temp.id('h1');
  perform pg_temp.ok('a results official sees the start list', n = 2, n::text);
  select public.save_heat_results(pg_temp.id('h1'), 1.2,
    jsonb_build_array(pg_temp.r('e1', 'ok', 11230), pg_temp.r('e2', 'ok', 11500)), null) into n;
  perform pg_temp.ok('a results official enters results and wind', n = 3, n::text);
  select public.save_heat_results(pg_temp.id('h1'), 1.2,
    jsonb_build_array(pg_temp.r('e1', 'ok', 11230), pg_temp.r('e2', 'ok', 11500)), null) into n;
  perform pg_temp.ok('saving the same results again changes nothing', n = 0, n::text);
  select count(*) into n from public.current_results where heat_id = pg_temp.id('h1') and created_by = pg_temp.id('ro') and revision_no = 1;
  perform pg_temp.ok('current results name who entered them', n = 2, n::text);

  err := null;
  begin perform public.save_heat_results(pg_temp.id('h1'), 1.2, jsonb_build_array(pg_temp.r('e3', 'ok', 12000)), null);
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('only athletes on the heat''s start list get results', err = 'not_on_start_list', err);
  err := null;
  begin perform public.save_heat_results(pg_temp.id('h2'), null, jsonb_build_array(pg_temp.r('e3', 'ok', null)), null);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a finished result needs a mark', err = '23514', err);
  err := null;
  begin perform public.save_heat_results(pg_temp.id('h2'), null, jsonb_build_array(pg_temp.r('e3', 'dnf', 12000)), null);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('DNS, DNF, DQ and NM carry no mark', err = '23514', err);

  err := null;
  begin update public.result_revisions set mark = 1 where heat_id = pg_temp.id('h1');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('results cannot be edited in place', err = '42501', err);
  err := null;
  begin delete from public.result_revisions where heat_id = pg_temp.id('h1');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('results cannot be deleted', err = '42501', err);

  err := null;
  begin insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a results official cannot approve', err = '42501', err);
end $$;

-- The start list of a heat with results is locked.
do $$
declare err text;
begin
  perform pg_temp.act_as('oa');
  err := null;
  begin perform public.save_start_list(pg_temp.id('rH'), 8, '[]'::jsonb);
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('a round with results cannot be seeded again', err = 'has_results', err);
  err := null;
  begin perform public.move_start_list_place(pg_temp.id('x1'), pg_temp.id('h1'), 1);
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('athletes in a heat with results cannot be moved', err = 'has_results', err);
  err := null;
  begin delete from public.heat_assignments where id = pg_temp.id('x1');
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('athletes in a heat with results cannot be taken off', err = 'has_results', err);
end $$;

-- Approval.
do $$
declare err text; n int; r record;
begin
  perform pg_temp.act_as('rf');
  err := null;
  begin insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h2'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('a heat without all its results cannot be approved', err = 'results_incomplete', err);

  perform pg_temp.act_as('ro');
  perform public.first_approve_heat(pg_temp.id('h1'));
  perform pg_temp.act_as('rf');
  insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  select count(*) into n from public.heat_approvals where heat_id = pg_temp.id('h1') and revoked_at is null and approved_by = pg_temp.id('rf');
  perform pg_temp.ok('a referee approves a heat someone else entered', n = 1, n::text);
  err := null;
  begin insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('an official heat cannot be approved twice', err = 'already_official', err);

  perform pg_temp.act_as('ro');
  err := null;
  begin perform public.save_heat_results(pg_temp.id('h1'), 1.2, jsonb_build_array(pg_temp.r('e1', 'ok', 11210)), null);
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('correcting an official heat needs a reason', err = 'reason_required', err);
  err := null;
  begin perform public.save_heat_results(pg_temp.id('h1'), 0.8, '[]'::jsonb, '  ');
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('changing the wind of an official heat needs a reason', err = 'reason_required', err);

  select public.save_heat_results(pg_temp.id('h1'), 1.2, jsonb_build_array(pg_temp.r('e1', 'ok', 11210)), 'Photo finish read again') into n;
  select * into r from public.heat_approvals where heat_id = pg_temp.id('h1');
  perform pg_temp.ok('a correction withdraws the approval, with its reason',
    n = 1 and r.revoked_at is not null and r.revoke_reason = 'Corrected: Photo finish read again', coalesce(r.revoke_reason, 'none'));
  select count(*) into n from public.current_results where heat_id = pg_temp.id('h1') and entry_id = pg_temp.id('e1') and revision_no = 2 and mark = 11210;
  perform pg_temp.ok('the correction is the current result', n = 1, n::text);
  select count(*) into n from public.result_revisions where heat_id = pg_temp.id('h1') and entry_id = pg_temp.id('e1');
  perform pg_temp.ok('the first result is kept in the history', n = 2, n::text);
end $$;

-- Two-person approval.
do $$
declare err text; n int;
begin
  perform pg_temp.act_as('rf');
  perform public.save_heat_results(pg_temp.id('h1'), 1.2, jsonb_build_array(pg_temp.r('e2', 'dq', null)), null);
  err := null;
  begin insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('nobody approves a heat with a result they entered', err = 'same_person', err);

  perform pg_temp.act_as('oa');
  update public.competitions set two_person_approval = false where id = pg_temp.id('c1');
  perform pg_temp.act_as('rf');
  insert into public.heat_approvals (event_round_id, heat_id) values (pg_temp.id('rH'), pg_temp.id('h1'));
  select count(*) into n from public.heat_approvals where heat_id = pg_temp.id('h1') and revoked_at is null;
  perform pg_temp.ok('with one-person approval they may', n = 1, n::text);
end $$;

-- Withdrawing an approval.
do $$
declare err text; n int; r record;
begin
  perform pg_temp.act_as('ro');
  update public.heat_approvals set revoke_reason = 'No' where heat_id = pg_temp.id('h1') and revoked_at is null;
  select count(*) into n from public.heat_approvals where heat_id = pg_temp.id('h1') and revoked_at is null;
  perform pg_temp.ok('a results official cannot withdraw an approval', n = 1, n::text);

  perform pg_temp.act_as('rf');
  update public.heat_approvals set revoke_reason = 'Protest upheld'
  where heat_id = pg_temp.id('h1') and revoked_at is null;
  select * into r from public.heat_approvals where heat_id = pg_temp.id('h1') and revoke_reason = 'Protest upheld';
  perform pg_temp.ok('a referee withdraws an approval with a reason, and nothing else changes',
    r.revoked_by = pg_temp.id('rf') and r.revoked_at is not null and r.approved_by = pg_temp.id('rf'), r.approved_by::text);
  err := null;
  begin update public.heat_approvals set revoke_reason = 'Again' where id = r.id;
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('a withdrawn approval stays as it was', err = 'append_only', err);
  err := null;
  begin delete from public.heat_approvals where id = r.id;
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('approvals cannot be deleted', err = '42501', err);
end $$;

do $$
declare n int;
begin
  perform pg_temp.act_as('out');
  select count(*) into n from public.result_revisions;
  perform pg_temp.ok('an outsider sees no results', n = 0, n::text);
  perform pg_temp.act_as('co');
  select count(*) into n from public.current_results;
  perform pg_temp.ok('a coach sees no results yet', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('anon has no access to results',
  not has_table_privilege('anon', 'public.result_revisions', 'select')
  and not has_table_privilege('anon', 'public.current_results', 'select')
  and not has_table_privilege('anon', 'public.heat_approvals', 'select')
  and not has_function_privilege('anon', 'public.save_heat_results(uuid, numeric, jsonb, text)', 'execute'));
select pg_temp.ok('results and approvals are audited',
  (select count(*) from public.audit_log where table_name in ('public.result_revisions', 'public.heat_approvals')) >= 8);

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
