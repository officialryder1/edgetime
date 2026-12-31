-- Limits on invitations (20270304000000). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare
  boss uuid := gen_random_uuid(); second uuid := gen_random_uuid(); org uuid; m uuid; e text; n int;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, second]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Invite Club', 'zz-invite-77', 'club', boss, now()) returning id into org;
  insert into public.role_assignments (user_id, role, organization_id) values (second, 'org_admin', org);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Invite', 'zz-invite-77', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  for i in 1..10 loop
    insert into public.invitations (organization_id, competition_id, email, role, token_hash) values (org, m, 'zz-one@example.test', 'competition_manager', encode(extensions.digest('a' || i, 'sha256'), 'hex'));
  end loop;
  insert into r values ('10 to one address', (select count(*) = 10 from public.invitations where competition_id = m));
  begin insert into public.invitations (organization_id, email, role, token_hash) values (org, 'ZZ-One@example.test', 'coach', encode(extensions.digest('a11', 'sha256'), 'hex')); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('the 11th is refused, in capitals and for the club too', e is not distinct from 'too_many_invitations');

  perform set_config('request.jwt.claims', json_build_object('sub', second, 'role', 'authenticated')::text, true);
  begin insert into public.invitations (organization_id, email, role, token_hash) values (org, 'zz-one@example.test', 'coach', encode(extensions.digest('b1', 'sha256'), 'hex')); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('another admin cannot go on to that address', e is not distinct from 'too_many_invitations');
  insert into public.invitations (organization_id, email, role, token_hash) values (org, 'zz-two@example.test', 'coach', encode(extensions.digest('b2', 'sha256'), 'hex'));
  insert into r values ('but may invite someone else', (select count(*) = 1 from public.invitations where email = 'zz-two@example.test'));

  -- Deleting the draft meet takes its 10 invitations away, not the count.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  delete from public.competitions where id = m;
  begin insert into public.invitations (organization_id, email, role, token_hash) select org, 'zz-bulk' || i || '@example.test', 'coach', encode(extensions.digest('c' || i, 'sha256'), 'hex') from generate_series(1, 41) i; e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('51 by one person at once is refused, deleted ones count', e is not distinct from 'too_many_invitations' and not exists (select 1 from public.competitions where id = m));
  insert into public.invitations (organization_id, email, role, token_hash) select org, 'zz-bulk' || i || '@example.test', 'coach', encode(extensions.digest('d' || i, 'sha256'), 'hex') from generate_series(1, 40) i;
  insert into r values ('50 is allowed', (select count(*) = 40 from public.invitations where email like 'zz-bulk%'));
  update public.invitations set revoked_at = now() where email = 'zz-bulk1@example.test';
  get diagnostics n = row_count;
  insert into r values ('cancelling still works at the limit', n = 1);

  -- Invitations of more than a day ago do not count.
  perform set_config('role', 'postgres', true);
  insert into public.audit_log (occurred_at, actor_id, action, table_name, new_data)
    select now() - interval '25 hours', second, 'INSERT', 'public.invitations', jsonb_build_object('invited_by', second, 'email', 'zz-old@example.test') from generate_series(1, 60);
  perform set_config('request.jwt.claims', json_build_object('sub', second, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.invitations (organization_id, email, role, token_hash) values (org, 'zz-old@example.test', 'coach', encode(extensions.digest('e1', 'sha256'), 'hex'));
  insert into r values ('and the next day it goes on', exists (select 1 from public.invitations where email = 'zz-old@example.test'));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
