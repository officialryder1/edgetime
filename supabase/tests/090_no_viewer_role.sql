-- Viewer is gone (20270320000000). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare
  boss uuid := gen_random_uuid(); vw uuid := gen_random_uuid(); two uuid := gen_random_uuid(); inv uuid := gen_random_uuid(); org uuid; m uuid; e text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, vw, two, inv]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Viewer Club', 'zz-viewer-90', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Viewer', 'zz-viewer-90', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;

  alter table public.invitations drop constraint invitations_no_viewer;
  -- Old rows, then the same three statements as in the migration.
  insert into public.role_assignments (user_id, role, competition_id) values (vw, 'competition_viewer', m), (two, 'competition_viewer', m), (two, 'competition_manager', m);
  insert into public.invitations (organization_id, competition_id, email, role, token_hash) values (org, m, inv || '@example.test', 'competition_viewer', encode(extensions.digest('v90', 'sha256'), 'hex'));
  delete from public.role_assignments v
  where v.role = 'competition_viewer' and exists (
    select 1 from public.role_assignments x where x.user_id = v.user_id and x.competition_id = v.competition_id and x.role = 'competition_manager'
  );
  update public.role_assignments set role = 'competition_manager' where role = 'competition_viewer';
  update public.invitations set role = 'competition_manager' where role = 'competition_viewer' and accepted_at is null;
  alter table public.invitations add constraint invitations_no_viewer check (role <> 'competition_viewer' or accepted_at is not null);
  insert into r values ('viewers become meet managers, once each', (select count(*) = 2 and bool_and(role = 'competition_manager') from public.role_assignments where competition_id = m));

  perform set_config('request.jwt.claims', json_build_object('sub', vw, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into r values ('and still see the draft meet', exists (select 1 from public.competitions where id = m));
  insert into r values ('but change nothing', not private.can_manage_competition(m));

  perform set_config('request.jwt.claims', json_build_object('sub', inv, 'role', 'authenticated')::text, true);
  perform public.accept_invitation('v90');
  insert into r values ('an open viewer link now makes a meet manager', exists (select 1 from public.role_assignments where user_id = inv and competition_id = m and role = 'competition_manager'));

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  begin insert into public.role_assignments (user_id, role, competition_id) values (boss, 'competition_viewer', m); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('the organizer cannot give viewer', e is not distinct from 'refused');
  begin insert into public.invitations (organization_id, competition_id, email, role, token_hash) values (org, m, 'zz@example.test', 'competition_viewer', encode(extensions.digest('w90', 'sha256'), 'hex')); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('nor invite one', e is not distinct from 'refused');
  insert into r values ('the other four still work', private.can_grant_competition_role(m, 'competition_manager') and private.can_grant_competition_role(m, 'referee') and private.can_grant_competition_role(m, 'results_official') and private.can_grant_competition_role(m, 'check_in_official'));
  perform set_config('role', 'postgres', true);
  insert into r values ('nobody is a viewer', not exists (select 1 from public.role_assignments where role = 'competition_viewer'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
