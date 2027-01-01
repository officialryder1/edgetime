-- The longer event list and its rules (20270129000100_event_catalogue). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (9). Uses the dev Benin Open and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; org uuid := 'c0ad62fb-6733-45fb-8788-fad556dff652'; g uuid; mixed uuid; target uuid; n integer;
begin
  insert into r values ('282 athletics events, every event in its own place', (select count(*) filter (where sport = 'track_and_field') = 282 and count(distinct sort_order) = count(*) from public.event_definitions));
  insert into r values ('every relay has lanes or a road flag or is long', not exists (select 1 from public.event_definitions where category = 'relay' and not uses_lanes and not road_race_profile and distance_m < 2000));
  alter table public.competition_events disable trigger competition_events_guard;
  insert into public.competition_events (competition_id, event_code, sex) values (comp, '110mH', 'women');
  alter table public.competition_events enable trigger competition_events_guard;

  perform set_config('request.jwt.claims', json_build_object('sub', 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.age_groups (competition_id, name) values (comp, 'Zz Any') returning id into g;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, '5km', 'mixed', g) returning id into mixed;
  insert into r values ('a mixed race gets its final', exists (select 1 from public.event_rounds where competition_event_id = mixed and kind = 'final'));
  begin insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, 'Pen', 'mixed', g); insert into r values ('no mixed combined event', false);
  exception when check_violation then insert into r values ('no mixed combined event', sqlerrm = 'combined_not_mixed'); end;
  begin insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, '110mH', 'women', g); insert into r values ('110m hurdles is for men', false);
  exception when check_violation then insert into r values ('110m hurdles is for men', sqlerrm = 'wrong_sex_for_event'); end;
  begin insert into public.event_definitions (code, name, category, result_type, sort_order) values ('Zz', 'Zz', 'sprint', 'time', 1); insert into r values ('organizers cannot change the list', false);
  exception when insufficient_privilege then insert into r values ('organizers cannot change the list', true); end;

  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Copy Meet', 'zz-copy-meet-047', 'track_and_field', 'state', now() + interval '300 days', now() + interval '301 days') returning id into target;
  n := public.copy_competition_setup(comp, target);
  insert into r values ('copying leaves out what the rules no longer allow', n = (select count(*) - 1 from public.competition_events where competition_id = comp)
    and not exists (select 1 from public.competition_events where competition_id = target and event_code = '110mH' and sex = 'women'));
  insert into r values ('and copies the mixed race', exists (select 1 from public.competition_events where competition_id = target and event_code = '5km' and sex = 'mixed'));
  reset role;
  insert into r values ('women and men both fit a mixed race', private.entry_problem(mixed, 'female', '2000-01-01') is null and private.entry_problem(mixed, 'male', '2000-01-01') is null);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where ok is not true), 'none') as failed from r;
rollback;
