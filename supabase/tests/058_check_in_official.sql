-- Check-in official (20270209000100). Run on dev with execute_sql; it rolls back. Expect passed = total (13).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); mgr uuid := gen_random_uuid(); desk uuid := gen_random_uuid(); looker uuid := gen_random_uuid();
  org uuid; m1 uuid; m2 uuid; ev uuid; ev2 uuid; rd uuid; a uuid; en uuid; en2 uuid; ht uuid; e text; n integer;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, mgr, desk, looker]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Desk Club', 'zz-desk-club-58', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz One', 'zz-one-58', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz Two', 'zz-two-58', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days') returning id into m2;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, '100m', 'women') returning id into ev;
  insert into public.competition_events (competition_id, event_code, sex) values (m2, '100m', 'women') returning id into ev2;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzola', 'Quill', 'female', '2001-01-01') returning id into a;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m1, ev, a) returning id into en;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m2, ev2, a) returning id into en2;
  select id into rd from public.event_rounds where competition_event_id = ev limit 1;
  insert into public.role_assignments (user_id, role, competition_id) values (mgr, 'competition_manager', m1), (looker, 'competition_viewer', m1);

  -- The organization admin gives the role; a meet manager cannot.
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into r values ('a manager cannot hand it out', not private.can_grant_competition_role(m1, 'check_in_official'));
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into r values ('the organization admin may', private.can_grant_competition_role(m1, 'check_in_official'));
  perform set_config('role', 'postgres', true);
  insert into public.role_assignments (user_id, role, competition_id) values (desk, 'check_in_official', m1);
  begin
    insert into public.role_assignments (user_id, role, organization_id) values (desk, 'check_in_official', org); e := null;
  exception when check_violation then e := 'refused'; end;
  insert into r values ('it belongs to one meet, not an organization', e is not distinct from 'refused');

  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into r values ('sees the draft meet and its entries', exists (select 1 from public.competitions where id = m1) and exists (select 1 from public.entries where id = en));
  insert into r values ('but not another draft meet', not exists (select 1 from public.competitions where id = m2));
  perform public.set_check_in(en, true);
  insert into r values ('checks in', (select checked_in_at is not null and checked_in_by = desk from public.entries where id = en));
  begin perform public.set_check_in(en, false); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('and may undo it (20270226000000)', e is null and (select checked_in_at is null from public.entries where id = en));
  begin perform public.set_check_in(en2, true); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('not on another meet', e is not distinct from 'refused');
  update public.entries set status = 'scratched' where id = en; get diagnostics n = row_count;
  insert into r values ('cannot scratch', n = 0);
  update public.competitions set check_in = true where id = m1; get diagnostics n = row_count;
  insert into r values ('cannot change the meet', n = 0);
  insert into r values ('cannot enter or approve results', not private.can_enter_results(rd) and not private.can_approve_results(rd));
  insert into r values ('cannot hand out roles', not private.can_grant_competition_role(m1, 'competition_viewer'));

  perform set_config('request.jwt.claims', json_build_object('sub', looker, 'role', 'authenticated')::text, true);
  begin perform public.set_check_in(en, true); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('a viewer still cannot check in', e is not distinct from 'refused');
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
