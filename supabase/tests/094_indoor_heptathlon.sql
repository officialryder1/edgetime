-- Men's short track heptathlon (20270325000000). Run on dev with execute_sql; it rolls back. Expect passed = total (5).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare boss uuid := gen_random_uuid(); org uuid; m uuid; ev uuid; ath uuid; en uuid; p record; h uuid;
  -- Ashton Eaton's world record of 2012: 6.79, 8.16, 14.56, 2.03, 7.68, 5.20, 2:32.77 = 6645.
  marks integer[] := array[6790, 816, 1456, 203, 7680, 520, 152770];
begin
  insert into auth.users (id, email) values (boss, boss || '@example.test');
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Hep Club', 'zz-hep-club-94', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, two_person_approval) values (org, 'Zz H', 'zz-h-94', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', false) returning id into m;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'Runner', 'male', '2000-01-01') returning id into ath;
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'Hepsh', 'men') returning id into ev;
  insert into r values ('it gets its seven events', (select string_agg(part_code, ' ' order by part) = '60m LJ SP HJ 60mH PV 1000msh' from public.event_rounds where competition_event_id = ev));
  perform set_config('role', 'postgres', true);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, ev, ath) returning id into en;
  -- As printed in the book.
  insert into r values ('60m, and 60m by hand', private.combined_points('Hepsh', 'men', 1::smallint, 6510, false) = 1064 and private.combined_points('Hepsh', 'men', 1::smallint, 6600, true) = private.combined_points('Hepsh', 'men', 1::smallint, 6840, false));
  insert into r values ('1000m', private.combined_points('Hepsh', 'men', 7::smallint, 149250, false) = 997);
  perform set_config('role', 'authenticated', true);
  for p in select * from public.event_rounds where competition_event_id = ev and part is not null order by part loop
    perform public.save_start_list(p.id, null, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', en, 'position', 1))));
    select id into h from public.heats where event_round_id = p.id;
    perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', marks[p.part])), null);
    insert into public.heat_approvals (event_round_id, heat_id) values (p.id, h);
  end loop;
  insert into r values ('the world record adds up to 6645', (select bool_and(total = 6645 and overall = 'ok' and official) from public.combined_results(ev)));
  insert into r values ('and counts for medals', (select count(*) = 1 and max(mark) = 6645 from public.competition_scoring(m)));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
