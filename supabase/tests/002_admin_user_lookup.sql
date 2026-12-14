-- Tests for migration 20261214000400_admin_user_lookup. DEV ONLY; rolls back.
-- Every row of the final result must say pass = true.

begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select on t_ids to anon, authenticated;
insert into t_ids values
  ('pa', '00000000-0000-4000-8000-0000000000b1'),
  ('u1', '00000000-0000-4000-8000-0000000000b2');

insert into auth.users (id, email, raw_user_meta_data, aud, role)
select v, k || '@test.edgetime.invalid', jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids;
insert into public.role_assignments (user_id, role) select v, 'platform_admin' from t_ids where k = 'pa';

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

do $$
declare
  n int;
  err text;
  found_name text;
begin
  -- platform admin finds a user by email, case-insensitively, with surrounding spaces
  perform pg_temp.act_as('pa');
  select full_name into found_name from public.admin_find_user('  U1@test.edgetime.invalid ');
  perform pg_temp.ok('admin finds user by email', found_name = 'Test U1', found_name);

  select count(*) into n from public.admin_find_user('nobody@test.edgetime.invalid');
  perform pg_temp.ok('unknown email returns no rows', n = 0);

  select count(*) into n from public.admin_user_emails(array(select v from t_ids));
  perform pg_temp.ok('admin reads emails for ids', n = 2);

  -- ordinary user is refused (cannot probe for accounts)
  perform pg_temp.act_as('u1');
  err := null;
  begin
    perform public.admin_find_user('pa@test.edgetime.invalid');
  exception when others then err := sqlstate;
  end;
  perform pg_temp.ok('non-admin cannot look up users', err = '42501', err);

  err := null;
  begin
    perform public.admin_user_emails(array(select v from t_ids));
  exception when others then err := sqlstate;
  end;
  perform pg_temp.ok('non-admin cannot read emails', err = '42501', err);
end $$;

-- anon has no execute privilege at all
select pg_temp.ok('anon cannot execute admin_find_user',
  not has_function_privilege('anon', 'public.admin_find_user(text)', 'execute'));
select pg_temp.ok('anon cannot execute admin_user_emails',
  not has_function_privilege('anon', 'public.admin_user_emails(uuid[])', 'execute'));

reset role;
select n, name, pass, detail from t_results order by n;
rollback;
