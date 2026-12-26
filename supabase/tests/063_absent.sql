-- Here or absent, and officials correcting it (20270213000000, 20270226000000). Run on dev with execute_sql; it rolls back. Expect passed = total (15).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); ref uuid := gen_random_uuid(); desk uuid := gen_random_uuid(); res uuid := gen_random_uuid(); looker uuid := gen_random_uuid();
  org uuid; m1 uuid; ev uuid; a uuid; b uuid; en uuid; en2 uuid; e text; t timestamptz;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, ref, desk, res, looker]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Lock Club', 'zz-lock-club-63', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz One', 'zz-one-63', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m1;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, '100m', 'women') returning id into ev;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzola', 'Quill', 'female', '2001-01-01') returning id into a;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzina', 'Reed', 'female', '2001-01-01') returning id into b;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m1, ev, a) returning id into en;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m1, ev, b) returning id into en2;
  insert into public.role_assignments (user_id, role, competition_id) values (ref, 'referee', m1), (desk, 'check_in_official', m1), (res, 'results_official', m1), (looker, 'competition_viewer', m1);

  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.mark_check_in(en, 'absent');
  select absent_at into t from public.entries where id = en;
  insert into r values ('an official marks absent', t is not null and (select checked_in_at is null and checked_in_by = desk from public.entries where id = en));
  perform public.mark_check_in(en, 'absent');
  insert into r values ('the same again is no error', (select absent_at = t from public.entries where id = en));
  perform public.mark_check_in(en2, 'in');
  perform public.save_check_in(ev);
  perform public.mark_check_in(en, 'in');
  insert into r values ('and may change it', (select checked_in_at is not null and absent_at is null from public.entries where id = en));
  insert into r values ('a change asks for Save again', (select check_in_saved_at is null from public.competition_events where id = ev));
  perform public.mark_check_in(en);
  perform public.mark_check_in(en2);
  insert into r values ('or clear it', (select bool_and(checked_in_at is null and absent_at is null) from public.entries where id in (en, en2)));
  perform public.mark_check_in(en, 'absent');
  begin update public.entries set absent_at = null where id = en; e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('but not by writing the table', e is not distinct from 'refused');
  begin perform public.mark_check_in(en2, 'late'); e := null; exception when invalid_parameter_value then e := sqlerrm; end;
  insert into r values ('only the two marks exist', e is not distinct from 'bad_mark');

  perform set_config('request.jwt.claims', json_build_object('sub', res, 'role', 'authenticated')::text, true);
  perform public.mark_check_in(en, 'in');
  insert into r values ('an event official may too', (select checked_in_at is not null and checked_in_by = res from public.entries where id = en));
  perform set_config('role', 'postgres', true);
  update public.competition_events set check_in_closes = 15 where id = ev;
  update public.event_rounds set starts_at = now() + interval '10 minutes' where competition_event_id = ev;
  perform set_config('role', 'authenticated', true);
  begin perform public.mark_check_in(en, 'absent'); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('not once check-in has closed', e is not distinct from 'closed');
  perform set_config('role', 'postgres', true);
  update public.competition_events set check_in_closes = null where id = ev;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', looker, 'role', 'authenticated')::text, true);
  begin perform public.mark_check_in(en2, 'in'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('a viewer marks nobody', e is not distinct from 'refused');

  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  perform public.mark_check_in(en, 'absent');
  insert into r values ('a referee marks it', (select checked_in_at is null and absent_at is not null and checked_in_by = ref from public.entries where id = en));
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform public.mark_check_in(en);
  insert into r values ('a manager clears it', (select checked_in_at is null and absent_at is null and checked_in_by is null from public.entries where id = en));
  update public.entries set status = 'scratched' where id = en2;
  begin perform public.mark_check_in(en2, 'absent'); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('a scratched entry takes no mark', e is not distinct from 'scratched');
  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  perform public.mark_check_in(en, 'in');
  insert into r values ('cleared, the official can mark again', (select checked_in_at is not null from public.entries where id = en));

  perform set_config('role', 'anon', true);
  begin perform public.mark_check_in(en, 'absent'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: refused', e is not distinct from 'refused');
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
