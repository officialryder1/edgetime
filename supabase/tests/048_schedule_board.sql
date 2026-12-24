-- The Schedule page's rules (20270130000000_schedule_board). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (14). Uses Benin Athletics Club and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare org uuid := 'c0ad62fb-6733-45fb-8788-fad556dff652'; me uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  comp uuid; target uuid; senior uuid; u20 uuid; u14 uuid; ev uuid; heat_round uuid; ath uuid; h uuid; other uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Schedule Meet', 'zz-schedule-meet-048', 'track_and_field', 'state', now() + interval '300 days', now() + interval '301 days') returning id into comp;
  insert into public.age_groups (competition_id, name, sort_order) values (comp, 'Senior', 0) returning id into senior;
  insert into public.age_groups (competition_id, name, max_age, sort_order) values (comp, 'U20', 19, 1) returning id into u20;
  insert into public.age_groups (competition_id, name, max_age, sort_order) values (comp, 'U14', 13, 2) returning id into u14;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, '100m', 'women', senior) returning id into ev;
  insert into public.event_rounds (competition_event_id, kind, starts_at, advance_by_place) values (ev, 'heat', now() + interval '300 days', 3) returning id into heat_round;

  update public.event_rounds set kind = 'semifinal', title = 'Invitational 100m' where id = heat_round;
  insert into r values ('a round changes kind and gets a title', exists (select 1 from public.event_rounds where id = heat_round and kind = 'semifinal' and title = 'Invitational 100m'));
  begin update public.event_rounds set kind = 'heat' where competition_event_id = ev and kind = 'final'; insert into r values ('the final stays', false);
  exception when check_violation then insert into r values ('the final stays', sqlerrm = 'final_stays'); end;

  perform public.set_event_age_groups(ev, array[senior, u20]);
  insert into r values ('another age group gets its own event', (select count(*) = 2 from public.competition_events where competition_id = comp and event_code = '100m'));
  insert into r values ('with the same rounds and rules, without times', exists (
    select 1 from public.event_rounds er join public.competition_events e on e.id = er.competition_event_id
    where e.competition_id = comp and e.age_group_id = u20 and er.kind = 'semifinal' and er.advance_by_place = 3 and er.starts_at is null));
  perform public.set_event_age_groups(ev, array[senior]);
  insert into r values ('and goes again while empty', (select count(*) = 1 from public.competition_events where competition_id = comp and event_code = '100m'));

  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'Runner', 'female', (now() - interval '18 years')::date) returning id into ath;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (comp, ev, ath);
  perform public.set_event_age_groups(ev, array[u20]);
  insert into r values ('an event with entries moves when they fit', exists (select 1 from public.competition_events e join public.entries en on en.competition_event_id = e.id where e.id = ev and e.age_group_id = u20));
  begin perform public.set_event_age_groups(ev, array[u14]); insert into r values ('and stays when they do not', false);
  exception when check_violation then insert into r values ('and stays when they do not', sqlerrm = 'entries_do_not_fit' and (select age_group_id = u20 from public.competition_events where id = ev)); end;
  perform public.set_event_age_groups(ev, array[u20, senior]);
  select id into other from public.competition_events where competition_id = comp and event_code = '100m' and age_group_id = senior;
  begin perform public.set_event_age_groups(other, array[senior]); insert into r values ('an event with entries is not removed', false);
  exception when check_violation then insert into r values ('an event with entries is not removed', sqlerrm = 'has_entries'); end;
  begin perform public.set_event_age_groups(ev, '{}'); insert into r values ('at least one age group', false);
  exception when invalid_parameter_value then insert into r values ('at least one age group', true); end;

  insert into public.heats (event_round_id, number, lanes) values (heat_round, 1, 8) returning id into h;
  update public.heats set starts_at = now() + interval '300 days' where id = h;
  insert into r values ('a heat has a time of its own', exists (select 1 from public.heats where id = h and starts_at is not null));

  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Schedule Copy', 'zz-schedule-copy-048', 'track_and_field', 'state', now() + interval '600 days', now() + interval '601 days') returning id into target;
  perform public.copy_competition_setup(comp, target);
  insert into r values ('copying a meet keeps titles', exists (select 1 from public.event_rounds er join public.competition_events e on e.id = er.competition_event_id where e.competition_id = target and er.title = 'Invitational 100m'));

  -- Someone with no part in the meet.
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000000048', 'role', 'authenticated')::text, true);
  begin perform public.set_event_age_groups(ev, array[u20]); insert into r values ('strangers cannot change age groups', false);
  exception when insufficient_privilege then insert into r values ('strangers cannot change age groups', true); end;
  update public.event_rounds set title = 'Mine' where id = heat_round;
  update public.heats set starts_at = null where id = h;
  reset role;
  insert into r values ('nor titles or heat times', exists (select 1 from public.event_rounds where id = heat_round and title = 'Invitational 100m') and exists (select 1 from public.heats where id = h and starts_at is not null));
  insert into r values ('signed-out visitors cannot call it', not has_function_privilege('anon', 'public.set_event_age_groups(uuid, uuid[])', 'execute') and has_function_privilege('anon', 'public.public_round_heats(uuid)', 'execute'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where ok is not true), 'none') as failed from r;
rollback;
