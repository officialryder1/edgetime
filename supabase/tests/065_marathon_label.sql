-- Marathon label (20270216000000). Run on dev with execute_sql; it rolls back. Expect passed = total (7).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare boss uuid := gen_random_uuid(); other uuid := gen_random_uuid(); org uuid; m1 uuid; m2 uuid; g uuid[]; ev uuid; n integer; e text;
begin
  insert into auth.users (id, email) values (boss, boss || '@example.test'), (other, other || '@example.test');
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Mar Club', 'zz-mar-club-65', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz M1', 'zz-m1-65', 'road_race', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz M2', 'zz-m2-65', 'road_race', 'club', now() + interval '60 days', now() + interval '61 days') returning id into m2;
  insert into public.age_groups (competition_id, name, sort_order) values (m1, 'Senior', 0), (m1, 'Open', 1);
  select array_agg(id order by sort_order) into g from public.age_groups where competition_id = m1;
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.competition_events (competition_id, event_code, sex) values (m1, 'Mar', 'men') returning id into ev;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, 'HM', 'men');
  insert into r values ('a new marathon has none chosen', (select race_label is null from public.competition_events where id = ev));
  update public.competition_events set race_label = 'gold' where competition_id = m1 and event_code = 'Mar';
  insert into public.competition_events (competition_id, event_code, sex) values (m1, 'Mar', 'women');
  insert into r values ('the women take it over', (select count(*) = 2 from public.competition_events where competition_id = m1 and race_label = 'gold'));
  perform public.set_event_age_groups(ev, g);
  insert into r values ('and another age group', (select count(*) = 3 from public.competition_events where competition_id = m1 and race_label = 'gold'));
  begin update public.competition_events set race_label = 'gold' where competition_id = m1 and event_code = 'HM'; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('other events have no label', e is not distinct from 'refused');
  begin update public.competition_events set race_label = 'diamond' where id = ev; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('unknown labels are refused', e is not distinct from 'refused');
  perform public.copy_competition_setup(m1, m2);
  insert into r values ('a copied meet keeps it', (select count(*) = 3 from public.competition_events where competition_id = m2 and race_label = 'gold'));
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  update public.competition_events set race_label = 'none' where competition_id = m1;
  get diagnostics n = row_count;
  insert into r values ('someone else changes nothing', n = 0);
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
