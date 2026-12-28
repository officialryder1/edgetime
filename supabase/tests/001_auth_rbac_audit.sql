-- RLS / permission tests for migration 20261214000200_auth_rbac_audit.
-- Runs inside one transaction and ROLLS BACK: leaves no data behind.
-- Run against the DEV project only. Every row of the final result must say pass = true.
--
-- Users:  pa = platform admin, oa = creates an organization (becomes org_admin),
--         u1 = ordinary user who gets a coach role, u2 = unrelated user.

begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select on t_ids to anon, authenticated;

insert into t_ids values
  ('pa', '00000000-0000-4000-8000-0000000000a1'),
  ('oa', '00000000-0000-4000-8000-0000000000a2'),
  ('u1', '00000000-0000-4000-8000-0000000000a3'),
  ('u2', '00000000-0000-4000-8000-0000000000a4');

insert into auth.users (id, email, raw_user_meta_data, aud, role)
select v, k || '@test.edgetime.invalid', jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids;

-- Bootstrap: the first platform admin is granted directly in SQL by the owner.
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

create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;

do $$
declare
  org uuid;
  n int;
  failed boolean;
  err text;
begin
  -- 1. profiles are created on sign-up, with the name from metadata
  perform pg_temp.ok('profile auto-created on sign-up',
    (select count(*) from public.profiles where id in (select v from t_ids)) = 4);
  perform pg_temp.ok('profile full_name copied from sign-up metadata',
    (select full_name from public.profiles where id = (select v from t_ids where k = 'u1')) = 'Test U1');

  -- 2. only platform admins create organizations, verified at once if they like; the creator becomes org_admin
  perform pg_temp.act_as('pa');
  insert into public.organizations (name, slug, kind, verified_at) values ('Zz Made By Us', 'zz-made-by-us', 'club', now())
    returning id into org;
  perform pg_temp.ok('platform admin can create a verified organization (insert ... returning works)',
    (select o.verified_at is not null from public.organizations o where o.id = org));

  perform pg_temp.act_as('oa');
  failed := false;
  begin
    insert into public.organizations (name, slug, kind) values ('Zz Own', 'zz-own', 'club');
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('ordinary user cannot create an organization', failed, err); err := null;

  -- An organization from before that rule: unverified, with its own admin.
  perform pg_temp.as_admin();
  insert into public.organizations (name, slug, kind, created_by)
    values ('Lagos Athletics Club', 'lagos-athletics-club', 'club', (select v from t_ids where k = 'oa')) returning id into org;
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('creator automatically becomes org_admin',
    exists (select 1 from public.role_assignments where user_id = (select v from t_ids where k = 'oa')
            and organization_id = org and role = 'org_admin'));

  failed := false;
  begin
    insert into public.organizations (name, slug, kind, verified_at) values ('Fake', 'fake-verified', 'club', now());
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('non-admin cannot create a pre-verified organization', failed, err); err := null;

  failed := false;
  begin
    insert into public.organizations (name, slug, kind, created_by)
    values ('Spoof', 'spoof-org', 'club', (select v from t_ids where k = 'u2'));
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('cannot create an organization on behalf of someone else', failed, err); err := null;

  -- 3. unverified organizations are private
  perform pg_temp.act_as('u2');
  perform pg_temp.ok('unrelated user cannot see an unverified organization',
    (select count(*) from public.organizations where id = org) = 0);
  perform pg_temp.act_as('anon');
  perform pg_temp.ok('anonymous cannot see an unverified organization',
    (select count(*) from public.organizations where id = org) = 0);

  -- 4. only platform admins verify
  perform pg_temp.act_as('oa');
  failed := false;
  begin
    update public.organizations set verified_at = now() where id = org;
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('org admin cannot verify their own organization', failed, err); err := null;

  perform pg_temp.act_as('pa');
  update public.organizations set verified_at = now() where id = org;
  get diagnostics n = row_count;
  perform pg_temp.ok('platform admin can verify an organization', n = 1);

  perform pg_temp.act_as('anon');
  perform pg_temp.ok('anonymous can see a verified organization',
    (select count(*) from public.organizations where id = org) = 1);

  -- 5. role management
  perform pg_temp.act_as('oa');
  insert into public.role_assignments (user_id, role, organization_id)
  values ((select v from t_ids where k = 'u1'), 'coach', org);
  perform pg_temp.ok('org admin can grant an org role in their organization', true);

  failed := false;
  begin
    insert into public.role_assignments (user_id, role) values ((select v from t_ids where k = 'oa'), 'platform_admin');
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('org admin cannot make themselves platform admin', failed, err); err := null;

  failed := false;
  begin
    insert into public.role_assignments (user_id, role, competition_id)
    values ((select v from t_ids where k = 'u1'), 'referee', gen_random_uuid());
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('org admin cannot grant competition roles (platform admin only until Phase 3)', failed, err); err := null;

  failed := false;
  begin
    insert into public.role_assignments (user_id, role, organization_id)
    values ((select v from t_ids where k = 'u1'), 'platform_admin', org);
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('role/scope mismatch rejected (platform_admin scoped to an org)', failed, err); err := null;

  perform pg_temp.act_as('u1');
  failed := false;
  begin
    insert into public.role_assignments (user_id, role, organization_id)
    values ((select v from t_ids where k = 'u2'), 'coach', org);
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('coach cannot grant roles', failed, err); err := null;

  failed := false;
  begin
    insert into public.role_assignments (user_id, role, organization_id)
    values ((select v from t_ids where k = 'u1'), 'org_admin', org);
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('coach cannot promote themselves to org admin', failed, err); err := null;

  delete from public.role_assignments where user_id = (select v from t_ids where k = 'oa');
  get diagnostics n = row_count;
  perform pg_temp.ok('coach cannot revoke the org admin''s role', n = 0);

  perform pg_temp.ok('user sees their own role',
    (select count(*) from public.role_assignments where user_id = (select v from t_ids where k = 'u1')) = 1);

  perform pg_temp.act_as('u2');
  perform pg_temp.ok('unrelated user cannot see others'' roles',
    (select count(*) from public.role_assignments) = 0);

  perform pg_temp.act_as('oa');
  perform pg_temp.ok('org admin sees roles in their organization',
    (select count(*) from public.role_assignments where organization_id = org) = 2);

  -- 6. profiles
  perform pg_temp.ok('org admin can see profiles of their members',
    exists (select 1 from public.profiles where id = (select v from t_ids where k = 'u1')));
  perform pg_temp.ok('org admin cannot see profiles of non-members',
    not exists (select 1 from public.profiles where id = (select v from t_ids where k = 'u2')));

  perform pg_temp.act_as('u1');
  update public.profiles set full_name = 'Coach One' where id = (select v from t_ids where k = 'u1');
  get diagnostics n = row_count;
  perform pg_temp.ok('user can update their own name', n = 1);

  update public.profiles set full_name = 'Hacked' where id = (select v from t_ids where k = 'u2');
  get diagnostics n = row_count;
  perform pg_temp.ok('user cannot update someone else''s profile', n = 0);

  failed := false;
  begin
    update public.profiles set created_at = now() - interval '1 year' where id = (select v from t_ids where k = 'u1');
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('user cannot change protected profile columns', failed, err); err := null;

  perform pg_temp.act_as('anon');
  failed := false;
  begin
    perform count(*) from public.profiles;
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('anonymous cannot read profiles', failed, err); err := null;

  -- 7. audit log
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('org admin cannot read the audit log',
    (select count(*) from public.audit_log) = 0);

  perform pg_temp.act_as('pa');
  perform pg_temp.ok('audit log recorded organization create + verify',
    (select count(*) from public.audit_log where table_name = 'public.organizations' and row_id = org::text) = 2);
  perform pg_temp.ok('audit log recorded the coach role grant with its actor',
    exists (select 1 from public.audit_log where table_name = 'public.role_assignments'
            and new_data ->> 'role' = 'coach' and actor_id = (select v from t_ids where k = 'oa')));

  failed := false;
  begin
    delete from public.audit_log;
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('platform admin cannot delete audit entries', failed, err); err := null;

  perform pg_temp.as_admin();
  failed := false;
  begin
    update public.audit_log set action = 'DELETE';
  exception when others then failed := true; err := sqlerrm;
  end;
  perform pg_temp.ok('even the database owner cannot rewrite audit entries', failed, err); err := null;

  -- 8. helper functions are not reachable through the Data API schema
  perform pg_temp.ok('helpers live in the private (non-API) schema',
    not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                where s.nspname = 'public' and p.proname in ('is_platform_admin', 'has_org_role', 'can_view_profile')));
end $$;

select pg_temp.as_admin();
select n, pass, name, detail from t_results order by n;

rollback;
