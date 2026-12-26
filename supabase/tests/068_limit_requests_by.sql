-- What decides who gets in (20270219000000). Run on dev with execute_sql; it rolls back. Expect passed = total (9).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
create function pg_temp.act(u uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true); end $$;
do $$
declare boss uuid := gen_random_uuid(); cat uuid := gen_random_uuid(); org uuid := gen_random_uuid(); m uuid; m2 uuid; ev uuid; k uuid[]; n integer;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
    select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb, 'authenticated', 'authenticated' from unnest(array[boss, cat]) u;
  insert into public.organizations (id, name, slug, kind, created_by, verified_at) values (org, 'Zz Limit Club', 'zz-limit-68', 'club', boss, now());
  insert into storage.objects (bucket_id, name) values ('profile-photos', cat::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, sex, date_of_birth, country_code, terms_version) values (cat, 'Zz', 'Coach', 'female', '2000-01-01', 'NG', 'demo-2026-12');
  with x as (insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, country_code)
    select cat, 'Zz', 'Runner' || i, 'female', '2001-01-01', 'NG' from generate_series(1, 5) i returning id) select array_agg(id) into k from x;
  perform pg_temp.act(boss);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, accept_automatically) values
    (org, 'Zz L', 'zz-l-68', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', false) returning id into m;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz L2', 'zz-l2-68', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days') returning id into m2;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'women') returning id into ev;
  update public.competition_events set max_entries = 1, entry_standard = 12000 where id = ev;
  insert into r values ('saved meets keep using both', (select limit_by = 'both' from public.competitions where id = m));
  update public.competitions set registration_open = false where id = m;
  insert into r values ('switching off leaves accepting alone', (select not accept_automatically from public.competitions where id = m));
  update public.competitions set registration_open = true, status = 'published' where id = m;
  insert into r values ('switching on accepts by itself', (select accept_automatically from public.competitions where id = m));

  update public.competitions set limit_by = 'standard' where id = m;
  perform pg_temp.act(cat);
  perform public.register_squad(m, k[1:3], array[ev, ev, ev], null, null, jsonb_build_object(k[1], jsonb_build_object(ev, '{"pb": 11900}'::jsonb), k[2], jsonb_build_object(ev, '{"pb": 11800}'::jsonb), k[3], jsonb_build_object(ev, '{"pb": 12500}'::jsonb)));
  insert into r values ('personal best: who made it is in, past the number', (select array_agg(status::text order by array_position(k, managed_athlete_id)) = '{accepted,accepted,pending}' from public.registrations where competition_event_id = ev));
  insert into r values ('and the event is not full', not exists (select 1 from public.full_events(m)));

  perform pg_temp.act(boss);
  update public.competitions set limit_by = 'entries' where id = m;
  update public.competition_events set max_entries = 3 where id = ev;
  perform pg_temp.act(cat);
  perform public.register_squad(m, k[4:4], array[ev], null, null, jsonb_build_object(k[4], jsonb_build_object(ev, '{"pb": 13000}'::jsonb)));
  insert into r values ('number of entries: in whatever the best', (select status = 'accepted' from public.registrations where managed_athlete_id = k[4]));
  insert into r values ('until it is full', (select array_agg(f) = array[ev] from public.full_events(m) f));

  perform pg_temp.act(boss);
  update public.competitions set limit_by = 'both' where id = m;
  insert into r values ('both: the number still counts', (select array_agg(f) = array[ev] from public.full_events(m) f));
  update public.competitions set limit_by = 'entries' where id = m;
  perform public.copy_competition_setup(m, m2);
  insert into r values ('a template carries the choice', (select limit_by = 'entries' from public.competitions where id = m2));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
