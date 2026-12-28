-- Heats move with their round (20270305000000). Run on dev with execute_sql; it rolls back. Expect passed = total (7).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare
  boss uuid := gen_random_uuid(); org uuid; m uuid; ev uuid; rd uuid; other uuid; n int;
  t timestamptz := '2027-06-05 09:00+00';
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values (boss, boss || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb);
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Heat Club', 'zz-heat-78', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Heats', 'zz-heat-78', 'track_and_field', 'club', t, t + interval '2 days') returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'men') returning id into ev;
  select id into rd from public.event_rounds where competition_event_id = ev and kind = 'final';
  if rd is null then insert into public.event_rounds (competition_event_id, kind) values (ev, 'final') returning id into rd; end if;
  insert into public.event_rounds (competition_event_id, kind, starts_at) values (ev, 'heat', t) returning id into other;
  update public.event_rounds set starts_at = t where id = rd;
  insert into public.heats (event_round_id, number, lanes, starts_at) values (rd, 1, 8, null), (rd, 2, 8, t + interval '5 minutes'), (rd, 3, 8, t + interval '12 minutes'), (other, 1, 8, t + interval '5 minutes');

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  update public.event_rounds set starts_at = t + interval '1 day 90 minutes' where id = rd;
  insert into r values ('heats keep their distance', (select array_agg(starts_at order by number) = array[null, t + interval '1 day 95 minutes', t + interval '1 day 102 minutes'] from public.heats where event_round_id = rd));
  insert into r values ('another round stays', (select starts_at = t + interval '5 minutes' from public.heats where event_round_id = other));
  update public.event_rounds set starts_at = t where id = rd;
  insert into r values ('earlier works too', (select starts_at = t + interval '5 minutes' from public.heats where event_round_id = rd and number = 2));
  update public.event_rounds set title = 'Zz' where id = rd;
  insert into r values ('a title moves nothing', (select starts_at = t + interval '5 minutes' from public.heats where event_round_id = rd and number = 2));
  update public.event_rounds set starts_at = null where id = rd;
  insert into r values ('no round time, no heat times', (select count(starts_at) = 0 from public.heats where event_round_id = rd));
  update public.event_rounds set starts_at = t where id = rd;
  insert into r values ('a first time leaves heats on the round', (select count(starts_at) = 0 from public.heats where event_round_id = rd));

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  update public.event_rounds set starts_at = t + interval '1 hour' where id = other;
  get diagnostics n = row_count;
  perform set_config('role', 'postgres', true);
  insert into r values ('a stranger moves nothing', n = 0 and (select starts_at = t + interval '5 minutes' from public.heats where event_round_id = other));
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
