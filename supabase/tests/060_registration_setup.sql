-- Registration settings (20270211000000). Run on dev with execute_sql; it rolls back. Expect passed = total (22).
begin;
create temp table r(name text, ok boolean, note text) on commit drop;
grant all on r to authenticated, anon;
create function pg_temp.act(u uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true); end $$;
create function pg_temp.err(sql text) returns text language plpgsql as $$ begin execute sql; return null; exception when others then return sqlerrm; end $$;
do $$
declare
  boss uuid := gen_random_uuid(); ann uuid := gen_random_uuid(); bea uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
  org uuid := gen_random_uuid(); m uuid; m2 uuid; e100 uuid; elj uuid; e200 uuid; e400 uuid; k uuid; k2 uuid; n integer; x text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
    select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb, 'authenticated', 'authenticated' from unnest(array[boss, ann, bea, cat]) u;
  insert into public.organizations (id, name, slug, kind, created_by, verified_at) values (org, 'Zz Setup Club', 'zz-setup-60', 'club', boss, now());
  insert into storage.objects (bucket_id, name) select 'profile-photos', u::text from unnest(array[ann, bea, cat]) u;
  insert into public.athlete_profiles (user_id, first_name, last_name, sex, date_of_birth, country_code, terms_version)
    select u, 'Zz', 'Runner', 'female', '2000-01-01', 'NG', 'demo-2026-12' from unnest(array[ann, bea, cat]) u;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, country_code) values (cat, 'Zz', 'One', 'female', '2001-01-01', 'NG') returning id into k;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, country_code) values (cat, 'Zz', 'Two', 'female', '2001-01-01', 'NG') returning id into k2;
  perform pg_temp.act(boss);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz Setup', 'zz-setup-60', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz Copy', 'zz-copy-60', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days') returning id into m2;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'women') returning id into e100;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '200m', 'women') returning id into e200;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '400m', 'women') returning id into e400;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'LJ', 'women') returning id into elj;
  update public.competitions set status = 'published' where id = m;
  update public.competition_events set entry_standard = 12000, max_entries = 1 where id = e100;
  update public.competition_events set entry_standard = 550 where id = elj;
  update public.competition_events set entries_open = false where id = e400;
  get diagnostics n = row_count; insert into r values ('a manager changes the settings', n = 1);
  insert into r values ('a maximum of 0 is refused', pg_temp.err(format('update public.competition_events set max_entries = 0 where id = %L', e200)) is not null);

  perform pg_temp.act(ann);
  update public.competition_events set entries_open = true where id = e400; get diagnostics n = row_count;
  insert into r values ('an athlete cannot', n = 0);
  update public.competitions set accept_automatically = true where id = m; get diagnostics n = row_count;
  insert into r values ('nor switch on accepting', n = 0);
  insert into r values ('a closed event takes no request', pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', m, e400)) = 'event_closed');
  perform public.register_for_events(m, array[e100, elj], null, null, jsonb_build_object(e100, '{"pb": 12500, "sb": 11900, "seed": "11.95"}'::jsonb, elj, '{"pb": 540}'::jsonb));
  insert into r values ('marks are kept with the request', exists (select 1 from public.registrations where competition_event_id = e100 and user_id = ann and pb = 12500 and sb = 11900 and seed_mark = '11.95' and status = 'pending'));
  insert into r values ('an unreadable seed mark is refused', pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[], null, null, %L)', m, e200, jsonb_build_object(e200, '{"seed":"quick"}'::jsonb))) is not null);
  perform pg_temp.act(bea);
  perform public.register_for_events(m, array[e100]);
  insert into r values ('waiting requests do not fill an event', (select count(*) from public.full_events(m)) = 0);
  insert into r values ('athletes cannot call the accepting itself', pg_temp.err(format('select private.accept_registration((select id from public.registrations where user_id = %L), null)', bea)) like 'permission denied%');
  insert into r values ('nor decide', pg_temp.err(format('select public.decide_registration((select id from public.registrations where user_id = %L), true)', bea)) = 'not_allowed');

  perform pg_temp.act(boss);
  perform public.decide_registration((select id from public.registrations where competition_event_id = e100 and user_id = ann), true);
  insert into r values ('accepting copies the marks to the entry', exists (select 1 from public.entries where competition_event_id = e100 and initial_pb = 12500 and initial_sb = 11900 and entry_mark = '11.95' and created_by = boss));
  insert into r values ('one more than the places is refused', pg_temp.err(format('select public.decide_registration(%L, true)', (select id from public.registrations where competition_event_id = e100 and user_id = bea))) = 'event_full');
  insert into r values ('accept all skips it', public.accept_registrations(array(select id from public.registrations where competition_event_id = e100 and status = 'pending')) = 0);
  perform pg_temp.act(cat);
  insert into r values ('athletes are told it is full', (select array_agg(f) from public.full_events(m) f) = array[e100]);
  insert into r values ('and it takes no request', pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', m, e100)) = 'event_full');
  perform pg_temp.act(boss);
  update public.entries set status = 'scratched' where competition_event_id = e100;
  update public.competitions set accept_automatically = true where id = m;

  perform pg_temp.act(cat);
  perform public.register_for_events(m, array[e200, elj, e100], null, null, jsonb_build_object(elj, '{"pb": 549}'::jsonb, e100, '{"pb": 12000}'::jsonb));
  insert into r values ('by itself: fits and meets the standard', (select array_agg(status::text order by competition_event_id = e200 desc) from public.registrations where user_id = cat and competition_event_id in (e200, e100)) = '{accepted,accepted}');
  insert into r values ('a scratched entry gave its place back, and it is taken again', (select array_agg(f) from public.full_events(m) f) = array[e100]);
  insert into r values ('below the standard waits', (select status from public.registrations where user_id = cat and competition_event_id = elj) = 'pending');
  insert into r values ('nobody decided the accepted ones', not exists (select 1 from public.registrations where user_id = cat and status = 'accepted' and decided_by is not null));
  n := public.register_squad(m, array[k, k2], array[elj, elj], null, null, jsonb_build_object(k, jsonb_build_object(elj, '{"pb": 560}'::jsonb), k2, jsonb_build_object(elj, '{}'::jsonb)));
  insert into r values ('a coach’s team: each by its own marks', n = 2 and (select string_agg(status::text, ',' order by managed_athlete_id = k desc) from public.registrations where user_id = cat and managed_athlete_id is not null) = 'accepted,pending');
  insert into r values ('an athlete does not get to see entries', not exists (select 1 from public.entries where competition_id = m));

  perform pg_temp.act(boss);
  perform public.copy_competition_setup(m, m2);
  insert into r values ('a template carries the settings, not the closed switch',
    (select accept_automatically from public.competitions where id = m2)
    and exists (select 1 from public.competition_events where competition_id = m2 and event_code = '100m' and max_entries = 1 and entry_standard = 12000)
    and not exists (select 1 from public.competition_events where competition_id = m2 and not entries_open));
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
