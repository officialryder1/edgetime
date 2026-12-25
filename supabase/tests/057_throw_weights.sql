-- Throwing weights (20270208000000). Run on dev with execute_sql; it rolls back. Expect passed = total (6).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); other uuid := gen_random_uuid(); org uuid; m1 uuid; m2 uuid; ev uuid; e text; n integer;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, other]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Throw Club', 'zz-throw-club-57', 'club', boss, now()) returning id into org;

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status) values
    (org, 'Zz One', 'zz-one-57', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', 'published') returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status) values
    (org, 'Zz Two', 'zz-two-57', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days', 'published') returning id into m2;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, 'SP', 'women') returning id into ev;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, '100mH', 'women');
  update public.competition_events set hurdle_cm = 76.2 where competition_id = m1 and event_code = '100mH';
  update public.competition_events set implement_g = 2720 where id = ev;
  insert into r values ('an organizer sets a weight', (select implement_g = 2720 from public.competition_events where id = ev));
  begin
    update public.competition_events set implement_g = 50000 where id = ev; e := null;
  exception when check_violation then e := 'refused'; end;
  insert into r values ('an impossible weight is refused', e is not distinct from 'refused');
  perform public.copy_competition_setup(m1, m2);
  insert into r values ('copying a meet keeps its weight', (select count(*) = 1 from public.competition_events where competition_id = m2 and event_code = 'SP' and implement_g = 2720));
  insert into r values ('and still its hurdle height', (select count(*) = 1 from public.competition_events where competition_id = m2 and event_code = '100mH' and hurdle_cm = 76.2 and implement_g is null));

  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  update public.competition_events set implement_g = 4000 where id = ev;
  get diagnostics n = row_count;
  insert into r values ('someone else cannot change it', n = 0);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
  insert into r values ('the public can read it', (select implement_g = 2720 from public.competition_events where id = ev));
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
