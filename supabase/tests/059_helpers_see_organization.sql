-- Helpers read the organization of their meet (20270210000000). Run on dev with execute_sql; it rolls back. Expect passed = total (7).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); helper uuid := gen_random_uuid(); stranger uuid := gen_random_uuid(); org uuid; org2 uuid; m uuid; n integer;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, helper, stranger]) u;
  insert into public.organizations (name, slug, kind, created_by) values ('Zz Unverified', 'zz-unverified-59', 'club', boss) returning id into org;
  insert into public.organizations (name, slug, kind, created_by) values ('Zz Other', 'zz-other-59', 'club', boss) returning id into org2;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz One', 'zz-one-59', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.role_assignments (user_id, role, competition_id) values (helper, 'check_in_official', m);

  perform set_config('request.jwt.claims', json_build_object('sub', helper, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into r values ('a helper reads the club of their meet', exists (select 1 from public.organizations where id = org));
  insert into r values ('with the meet, in one query', exists (select 1 from public.competitions c join public.organizations o on o.id = c.organization_id where c.id = m));
  insert into r values ('not another unverified club', not exists (select 1 from public.organizations where id = org2));
  update public.organizations set name = 'Zz Changed' where id = org; get diagnostics n = row_count;
  insert into r values ('and cannot change it', n = 0);

  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  insert into r values ('someone else still cannot see it', not exists (select 1 from public.organizations where id = org));
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
  insert into r values ('nor can the public', not exists (select 1 from public.organizations where id = org));
  insert into r values ('the public still sees verified ones', exists (select 1 from public.organizations where verified_at is not null));
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
