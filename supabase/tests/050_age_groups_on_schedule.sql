-- Age groups for several events at once (20270201000000_age_groups_on_schedule). Run on dev with execute_sql; it rolls
-- back. Expect passed = total (8). Uses Benin Athletics Club and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare org uuid := 'c0ad62fb-6733-45fb-8788-fad556dff652'; me uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  comp uuid; senior uuid; u20 uuid; u14 uuid; a uuid; b uuid; ath uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Ages Meet', 'zz-ages-meet-050', 'track_and_field', 'state', now() + interval '300 days', now() + interval '301 days') returning id into comp;
  insert into public.age_groups (competition_id, name, sort_order) values (comp, 'Senior', 0) returning id into senior;
  insert into public.age_groups (competition_id, name, max_age, sort_order) values (comp, 'U20', 19, 1) returning id into u20;
  insert into public.age_groups (competition_id, name, max_age, sort_order) values (comp, 'U14', 13, 2) returning id into u14;
  insert into public.competition_events (competition_id, event_code, sex) values (comp, '100m', 'women') returning id into a;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, '200m', 'women', u14) returning id into b;
  update public.event_rounds set starts_at = now() + interval '300 days' where competition_event_id = a;

  perform public.add_event_age_groups(array[a, b], array[senior, u20]);
  insert into r values ('an event without one moves to the first', (select age_group_id = senior from public.competition_events where id = a));
  insert into r values ('and keeps its time', exists (select 1 from public.event_rounds where competition_event_id = a and starts_at is not null));
  insert into r values ('and gets the others', (select count(*) = 2 from public.competition_events where competition_id = comp and event_code = '100m'));
  insert into r values ('an event keeps the age groups it had', (select count(*) = 3 from public.competition_events where competition_id = comp and event_code = '200m') and (select age_group_id = u14 from public.competition_events where id = b));
  perform public.add_event_age_groups(array(select id from public.competition_events where competition_id = comp), array[senior]);
  insert into r values ('doing it again changes nothing', (select count(*) = 5 from public.competition_events where competition_id = comp));

  insert into public.competition_events (competition_id, event_code, sex) values (comp, '400m', 'women') returning id into a;
  insert into public.competition_events (competition_id, event_code, sex) values (comp, '60m', 'women') returning id into b;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'Runner', 'female', (now() - interval '30 years')::date) returning id into ath;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (comp, b, ath);
  begin perform public.add_event_age_groups(array[a, b], array[u14]); insert into r values ('one that does not fit stops them all', false);
  exception when check_violation then insert into r values ('one that does not fit stops them all', sqlerrm = 'entries_do_not_fit' and (select age_group_id is null from public.competition_events where id = a)); end;
  begin perform public.add_event_age_groups(array[a], '{}'); insert into r values ('at least one age group', false);
  exception when invalid_parameter_value then insert into r values ('at least one age group', true); end;

  -- Someone with no part in the meet.
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000000050', 'role', 'authenticated')::text, true);
  begin perform public.add_event_age_groups(array[a], array[senior]); insert into r values ('strangers cannot', false);
  exception when insufficient_privilege then insert into r values ('strangers cannot', true); end;
  execute 'reset role';
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where not ok) failed from r;
rollback;
