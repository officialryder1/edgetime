-- Who sees a meet's officials (20270321000000). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); mgr uuid := gen_random_uuid(); ref uuid := gen_random_uuid(); out uuid := gen_random_uuid(); org uuid; m uuid; m2 uuid; n int; e text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, mgr, ref, out]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz List Club', 'zz-list-91', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz List', 'zz-list-91', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz List 2', 'zz-list-91b', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m2;
  insert into public.role_assignments (user_id, role, competition_id, event_groups) values (mgr, 'competition_manager', m, null), (ref, 'referee', m, array['track']), (ref, 'referee', m2, null);

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into r values ('meet manager sees both people', (select count(*) = 2 from public.meet_officials(m)));
  insert into r values ('with name, role and events', exists (select 1 from public.meet_officials(m) where user_id = ref and full_name = 'Zz Test' and role = 'referee' and event_groups = array['track']));
  insert into r values ('not of another meet', not exists (select 1 from public.meet_officials(m2)));
  insert into r values ('nor the profile, which has the phone number', not exists (select 1 from public.profiles where id = ref));
  delete from public.role_assignments where user_id = ref and competition_id = m; get diagnostics n = row_count;
  insert into r values ('and removes nobody', n = 0);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into r values ('the organizer sees them', (select count(*) = 2 from public.meet_officials(m)));
  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  select count(*) into n from public.meet_officials(m);
  perform set_config('request.jwt.claims', json_build_object('sub', out, 'role', 'authenticated')::text, true);
  insert into r values ('a referee and an outsider see nothing', n = 0 and not exists (select 1 from public.meet_officials(m)));
  perform set_config('role', 'anon', true);
  begin perform 1 from public.meet_officials(m); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('visitors are refused', e is not distinct from 'refused');
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
