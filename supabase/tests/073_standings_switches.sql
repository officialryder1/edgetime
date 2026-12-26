-- Medal table and athlete points switch separately (20270228000000). Run on dev with execute_sql; it rolls back. Expect passed = total (6).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare boss uuid := gen_random_uuid(); other uuid := gen_random_uuid(); org uuid; a uuid; b uuid; n integer; e text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, other]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Switch Club', 'zz-switch-73', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz A', 'zz-a-73', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into a;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz B', 'zz-b-73', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days') returning id into b;
  insert into r values ('a new meet has both on', (select medal_table and athlete_points from public.competitions where id = a));

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  update public.competitions set scoring_points = '{10,5}' where id = a;
  update public.competitions set athlete_points = false where id = a;
  insert into r values ('points off, medals still on, the points kept', (select medal_table and not athlete_points and scoring_points = '{10,5}' from public.competitions where id = a));
  perform public.copy_competition_setup(a, b);
  insert into r values ('copied to the next meet', (select medal_table and not athlete_points and scoring_points = '{10,5}' from public.competitions where id = b));
  update public.competitions set medal_table = false, athlete_points = true where id = a;
  insert into r values ('medals off, points on', (select not medal_table and athlete_points from public.competitions where id = a));

  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  update public.competitions set medal_table = true where id = a;
  get diagnostics n = row_count;
  insert into r values ('someone else changes nothing', n = 0);
  perform set_config('role', 'anon', true);
  begin update public.competitions set medal_table = true where id = a; e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: refused', e is not distinct from 'refused');
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
