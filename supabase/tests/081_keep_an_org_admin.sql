-- An organization keeps an admin (20270308000000). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); coach uuid := gen_random_uuid(); boss uuid := gen_random_uuid(); org uuid; org2 uuid; e text; n int;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[a, b, coach, boss]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Two Admins', 'zz-two-admins-81', 'club', a, now()) returning id into org;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Going', 'zz-going-81', 'club', a, now()) returning id into org2;
  insert into public.role_assignments (user_id, role, organization_id) values (b, 'org_admin', org), (coach, 'coach', org);
  insert into public.role_assignments (user_id, role) values (boss, 'platform_admin');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  begin delete from public.role_assignments where organization_id = org and role = 'org_admin'; e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('not both admins in one go', e is not distinct from 'last_admin' and (select count(*) from public.role_assignments where organization_id = org and role = 'org_admin') = 2);
  delete from public.role_assignments where organization_id = org and user_id = coach;
  insert into r values ('another member can be removed', not exists (select 1 from public.role_assignments where organization_id = org and user_id = coach));
  delete from public.role_assignments where organization_id = org and user_id = b;
  insert into r values ('one of two admins can be removed', not exists (select 1 from public.role_assignments where organization_id = org and user_id = b));
  begin delete from public.role_assignments where organization_id = org and user_id = a; e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('the last admin cannot leave', e is not distinct from 'last_admin');

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  delete from public.role_assignments where organization_id = org;
  get diagnostics n = row_count;
  insert into r values ('someone removed can remove nobody', n = 0);

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  delete from public.role_assignments where organization_id = org and user_id = a;
  insert into r values ('a platform admin may remove the last', not exists (select 1 from public.role_assignments where organization_id = org));
  perform set_config('role', 'postgres', true);

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  delete from public.organizations where id = org2;
  insert into r values ('deleting an organization still takes its roles', not exists (select 1 from public.role_assignments where organization_id = org2));
  insert into r values ('nobody can call the function', not has_function_privilege('authenticated', 'private.keep_an_org_admin()', 'execute'));
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
