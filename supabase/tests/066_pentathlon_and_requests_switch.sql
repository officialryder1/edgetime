-- Pentathlon events (20270217000000, men's 20270220000000) and the requests switch (20270217000100). Run on dev with execute_sql; it rolls back. Expect passed = total (13).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare boss uuid := gen_random_uuid(); org uuid; m uuid; men uuid; women uuid; short uuid; hj uuid; ath uuid; en uuid; p record; h uuid;
  marks integer[] := array[8000, 180, 1400, 600, 130000];
begin
  insert into auth.users (id, email) values (boss, boss || '@example.test');
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Pen Club', 'zz-pen-club-66', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, two_person_approval) values (org, 'Zz P', 'zz-p-66', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', false) returning id into m;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'Runner', 'female', '2000-01-01') returning id into ath;
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'Pen', 'men') returning id into men;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'Pen', 'women') returning id into women;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'Pensh', 'women') returning id into short;
  insert into r values ('women get their five events', (select string_agg(part_code, ' ' order by part) = '60mH HJ SP LJ 800m' from public.event_rounds where competition_event_id = women));
  insert into r values ('men get the official five', (select string_agg(part_code, ' ' order by part) = '60mH LJ SP HJ 1000m' from public.event_rounds where competition_event_id = men));
  insert into r values ('the short track one too', (select string_agg(part_code, ' ' order by part) = '60mH HJ SP LJ 800msh' from public.event_rounds where competition_event_id = short));

  perform set_config('role', 'postgres', true);
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, women, ath) returning id into en;
  -- Checked by hand with the published formula.
  insert into r values ('women score with their own hurdles table', private.combined_points('Pen', 'women', 1::smallint, 8000, false) = floor(20.0479 * power(9.0, 1.835)));
  insert into r values ('men''s 1000m, jumps in their new places', private.combined_points('Pen', 'men', 5::smallint, 170000, false) = floor(0.08713 * power(135.5, 1.85)) and private.combined_points('Pen', 'men', 2::smallint, 700, false) = floor(0.14354 * power(480, 1.4)) and private.combined_points('Pen', 'men', 4::smallint, 200, false) = floor(0.8465 * power(125, 1.42)));
  insert into r values ('men with theirs', private.combined_points('Pen', 'men', 1::smallint, 8000, false) = floor(20.5173 * power(7.5, 1.92)));
  perform set_config('role', 'authenticated', true);
  for p in select * from public.event_rounds where competition_event_id = women and part is not null order by part loop
    perform public.save_start_list(p.id, null, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', en, 'position', 1))));
    select id into h from public.heats where event_round_id = p.id;
    perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', marks[p.part])), null);
    insert into public.heat_approvals (event_round_id, heat_id) values (p.id, h);
  end loop;
  insert into r values ('the five add up', (select bool_and(total = s and official and overall = 'ok') and max(s) > 4000 from (select total, official, overall, sum(points) over () s from public.combined_results(women)) x));

  update public.competitions set registration_open = false where id = m;
  insert into r values ('off closes every event', not exists (select 1 from public.competition_events where competition_id = m and entries_open));
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'HJ', 'men') returning id into hj;
  insert into r values ('an event added while off is closed', (select not entries_open from public.competition_events where id = hj));
  update public.competition_events set entries_open = true where id = hj;
  insert into r values ('opening one switches requests on', (select registration_open from public.competitions where id = m));
  insert into r values ('for that one only', (select count(*) = 1 from public.competition_events where competition_id = m and entries_open));
  update public.competition_events set entries_open = false where id = hj;
  insert into r values ('closing one leaves the switch', (select registration_open from public.competitions where id = m));
  update public.competitions set registration_open = false where id = m;
  update public.competitions set registration_open = true where id = m;
  insert into r values ('on opens them all', (select count(*) = 4 from public.competition_events where competition_id = m and entries_open));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
