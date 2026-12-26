-- Check-in times (20270212000000). Run on dev with execute_sql; it rolls back. Expect passed = total (14).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); ref uuid := gen_random_uuid(); desk uuid := gen_random_uuid();
  org uuid; m1 uuid; m2 uuid; ev uuid; ev_new uuid; a uuid; en uuid; e text; n integer;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, ref, desk]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Time Club', 'zz-time-club-62', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz One', 'zz-one-62', 'track_and_field', 'club', now() - interval '1 day', now() + interval '3 days') returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz Two', 'zz-two-62', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days') returning id into m2;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, '100m', 'women') returning id into ev;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzola', 'Quill', 'female', '2001-01-01') returning id into a;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m1, ev, a) returning id into en;
  insert into public.role_assignments (user_id, role, competition_id) values (ref, 'referee', m1), (desk, 'check_in_official', m1);

  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  update public.competition_events set check_in_opens = 60 where id = ev; get diagnostics n = row_count;
  insert into r values ('an official cannot set the times', n = 0);

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  update public.competition_events set check_in_opens = 60, check_in_closes = 15 where id = ev; get diagnostics n = row_count;
  insert into r values ('a manager can', n = 1);
  begin update public.competition_events set check_in_closes = 60 where id = ev; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('it cannot close before it opens', e is not distinct from 'refused');

  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  insert into r values ('no start time: no limit', public.set_check_in(en, true));

  perform set_config('role', 'postgres', true);
  update public.entries set checked_in_at = null, checked_in_by = null where id = en;
  update public.event_rounds set starts_at = now() + interval '61 minutes' where competition_event_id = ev;
  perform set_config('role', 'authenticated', true);
  begin perform public.set_check_in(en, true); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('61 minutes before: not open yet', e is not distinct from 'not_open_yet');

  perform set_config('role', 'postgres', true);
  update public.event_rounds set starts_at = now() + interval '60 minutes' where competition_event_id = ev;
  perform set_config('role', 'authenticated', true);
  insert into r values ('60 minutes before: open', public.set_check_in(en, true));

  perform set_config('role', 'postgres', true);
  update public.event_rounds set starts_at = now() + interval '15 minutes' where competition_event_id = ev;
  perform set_config('role', 'authenticated', true);
  begin perform public.set_check_in(en, false); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('closed: an official cannot undo either', e is not distinct from 'closed');
  perform set_config('role', 'postgres', true);
  update public.entries set checked_in_at = null, checked_in_by = null where id = en;
  perform set_config('role', 'authenticated', true);
  begin perform public.set_check_in(en, true); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('15 minutes before: closed', e is not distinct from 'closed' and (select checked_in_at is null from public.entries where id = en));

  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  perform public.set_check_in(en, true);
  perform public.set_check_in(en, false);
  insert into r values ('a referee still can, and undo', (select checked_in_at is null from public.entries where id = en));
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into r values ('and a manager', public.set_check_in(en, true));

  update public.competition_events set check_in_closes = null where id = ev;
  perform set_config('role', 'postgres', true);
  update public.entries set checked_in_at = null, checked_in_by = null where id = en;
  update public.event_rounds set starts_at = now() - interval '5 minutes' where competition_event_id = ev;
  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.set_check_in(en, true);
  insert into r values ('no closing time: never closes', (select checked_in_at is not null from public.entries where id = en));

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  update public.competition_events set check_in_opens = 90, check_in_closes = 20 where id = ev;
  perform public.copy_competition_setup(m1, m2);
  select id into ev_new from public.competition_events where competition_id = m2;
  insert into r values ('a template copies the times', (select check_in_opens = 90 and check_in_closes = 20 from public.competition_events where id = ev_new));

  perform set_config('role', 'anon', true);
  begin perform public.set_check_in(en, false); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: refused', e is not distinct from 'refused');
  perform set_config('role', 'postgres', true);
  insert into r values ('and still nothing changed', (select checked_in_at is not null from public.entries where id = en));
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
