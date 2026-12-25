-- Decathlon and heptathlon (20270215000100 and 200). Run on dev with execute_sql; it rolls back. Expect passed = total (18).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); org uuid; m1 uuid; m2 uuid; ev uuid; hep uuid; sprint uuid; ath uuid[]; en uuid[]; fast uuid;
  marks integer[] := array[10550, 780, 1600, 205, 48420, 13750, 5054, 545, 7190, 276110];
  p record; h uuid; e text; n integer; g uuid[];
begin
  insert into auth.users (id, email, raw_user_meta_data) values (boss, boss || '@example.test', '{"full_name":"Zz Test"}'::jsonb);
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Dec Club', 'zz-dec-club-64', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, two_person_approval) values
    (org, 'Zz One', 'zz-one-64', 'track_and_field', 'club', now() + interval '30 days', now() + interval '32 days', false) returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values
    (org, 'Zz Two', 'zz-two-64', 'track_and_field', 'club', now() + interval '60 days', now() + interval '62 days') returning id into m2;
  insert into public.age_groups (competition_id, name, sort_order) values (m1, 'Senior', 0), (m1, 'Open', 1);
  select array_agg(id order by sort_order) into g from public.age_groups where competition_id = m1;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (m1, 'Dec', 'men', g[1]) returning id into ev;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (m1, 'Hep', 'women', g[1]) returning id into hep;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (m1, '100m', 'men', g[1]) returning id into sprint;
  insert into r values ('a decathlon gets its ten events and a final', (select count(*) = 11 and string_agg(part_code, ' ' order by part) = '100m LJ SP HJ 400m 110mH DT PV JT 1500m' from public.event_rounds where competition_event_id = ev));
  insert into r values ('a heptathlon gets seven, a 100m none', (select count(*) = 8 from public.event_rounds where competition_event_id = hep) and (select count(*) = 1 from public.event_rounds where competition_event_id = sprint));

  with x as (insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) select org, 'Zz', 'Runner' || i, 'male', '2000-01-01' from generate_series(1, 3) i returning id) select array_agg(id) into ath from x;
  with x as (insert into public.entries (competition_id, competition_event_id, athlete_id, initial_pb) select m1, ev, a, 7000 from unnest(ath) a returning id) select array_agg(id) into en from x;

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin insert into public.event_rounds (competition_event_id, kind, part, part_code) values (sprint, 'part', 1, 'LJ'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('a manager cannot invent an event inside', e is not distinct from 'refused');
  begin update public.event_rounds set kind = 'part' where competition_event_id = sprint; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('or turn a round into one', e is not distinct from 'refused');
  update public.event_rounds set timing = 'hand', starts_at = now() + interval '30 days' where competition_event_id = ev and part = 1;
  insert into r values ('nothing to show before a start list', not exists (select 1 from public.combined_results(ev)));

  -- The first athlete has Kevin Mayer's world record marks, the second no mark in the long jump, the third misses the shot.
  for p in select * from public.event_rounds where competition_event_id = ev and part is not null order by part loop
    perform public.save_start_list(p.id, null, jsonb_build_array((select jsonb_agg(jsonb_build_object('entry', en[i], 'position', i)) from generate_series(1, case when p.part > 3 then 2 else 3 end) i)));
    select id into h from public.heats where event_round_id = p.id;
    perform public.save_heat_results(h, null, (select jsonb_agg(case
      when p.part = 2 and i = 2 then jsonb_build_object('entry', en[i], 'status', 'nm')
      when p.part = 3 and i = 3 then jsonb_build_object('entry', en[i], 'status', 'dns')
      else jsonb_build_object('entry', en[i], 'status', 'ok', 'mark', marks[p.part]) end)
      from generate_series(1, case when p.part > 3 then 2 else 3 end) i), null);
    if p.part = 1 then
      insert into r values ('hand times go up to the next tenth and get 0.24 s more', (select points = 897 from public.combined_results(ev) where entry_id = en[1] and part = 1));
      update public.event_rounds set timing = 'fat' where id = p.id;
      insert into r values ('electronic ones do not', (select points = 963 and total = 963 and overall = 'ok' and not official from public.combined_results(ev) where entry_id = en[1] and part = 1));
      insert into r values ('the decathlon best is no 100m best', not exists (select 1 from public.round_bests(p.id) where pb is not null));
    end if;
    if p.part = 10 then
      insert into r values ('live, not official, before the last sign-off', (select heats = 10 and started = 10 and official = 9 from public.public_round_progress(m1) x join public.event_rounds er on er.id = x.event_round_id where er.competition_event_id = ev and er.kind = 'final'));
      insert into r values ('and no medals yet', not exists (select 1 from public.competition_scoring(m1)));
    end if;
    insert into public.heat_approvals (event_round_id, heat_id) values (p.id, h);
  end loop;
  insert into r values ('the world record adds up to 9126', (select bool_and(total = 9126 and overall = 'ok' and official) from public.combined_results(ev) where entry_id = en[1]));
  insert into r values ('no mark is 0 points and goes on', (select bool_and(total = 9126 - 1010 and overall = 'ok') from public.combined_results(ev) where entry_id = en[2]));
  insert into r values ('not starting an event ends it', (select bool_and(overall = 'dnf') from public.combined_results(ev) where entry_id = en[3]));
  insert into r values ('medals count the totals once', (select count(*) = 3 and max(mark) = 9126 and count(mark) = 2 and bool_and(result_type = 'points') from public.competition_scoring(m1)));

  -- A 100m run later knows the 100m of the decathlon as a best.
  perform set_config('role', 'postgres', true);
  update public.event_rounds set starts_at = now() + interval '31 days' where competition_event_id = sprint;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m1, sprint, ath[1]) returning id into fast;
  perform set_config('role', 'authenticated', true);
  select id into h from public.event_rounds where competition_event_id = sprint;
  perform public.save_start_list(h, 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', fast, 'position', 4))));
  insert into r values ('its 100m counts as a 100m best', (select pb = 10550 from public.round_bests(h)));

  perform public.set_event_age_groups(ev, g);
  insert into r values ('another age group gets the same events and timing', (select count(*) = 11 and count(*) filter (where er.timing = 'fat') = 1 from public.event_rounds er join public.competition_events ce on ce.id = er.competition_event_id where ce.competition_id = m1 and ce.event_code = 'Dec' and ce.age_group_id = g[2]));
  perform public.copy_competition_setup(m1, m2);
  insert into r values ('a copied meet has them too, with their times', (select count(*) = 22 and count(*) filter (where er.part = 1 and er.starts_at is not null) = 1 from public.event_rounds er join public.competition_events ce on ce.id = er.competition_event_id where ce.competition_id = m2 and ce.event_code = 'Dec'));

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  insert into r values ('nobody outside sees a draft', not exists (select 1 from public.combined_results(ev)));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
