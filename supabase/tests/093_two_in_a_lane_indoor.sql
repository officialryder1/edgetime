-- Two in a lane in the 800m, and indoor meets (20270323000000, 20270324000000). Run as the database owner; everything is rolled back.
-- Expect passed = total (14). Uses the dev organization c0ad62fb… and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare org uuid := 'c0ad62fb-6733-45fb-8788-fad556dff652'; m uuid; ev uuid; ev4 uuid; rd uuid; rd4 uuid; h uuid; x uuid; e uuid[]; f uuid[]; i integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, indoor)
    values (org, 'Zz Lane Meet', 'zz-lane-meet-093', 'track_and_field', 'state', now() + interval '300 days', now() + interval '301 days', true) returning id into m;
  insert into r values ('a meet can be indoor', (select indoor from public.competitions where id = m));
  begin update public.competitions set profile = 'road_race' where id = m; insert into r values ('a road race cannot be indoor', false);
  exception when check_violation then insert into r values ('a road race cannot be indoor', true); end;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '800m', 'women') returning id into ev;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '400m', 'women') returning id into ev4;
  select id into rd from public.event_rounds where competition_event_id = ev;
  select id into rd4 from public.event_rounds where competition_event_id = ev4;
  for i in 1 .. 4 loop
    insert into public.athletes (organization_id, first_name, last_name, sex) values (org, 'Zz', 'Lane' || i, 'female') returning id into x;
    insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, ev, x) returning id into h; e[i] := h;
    insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, ev4, x) returning id into h; f[i] := h;
  end loop;
  perform public.save_start_list(rd, 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', e[1], 'position', 1), jsonb_build_object('entry', e[2], 'position', 2.1), jsonb_build_object('entry', e[3], 'position', 2.2))));
  insert into r values ('a list with two in a lane is saved', (select array_agg(position order by position) = array[1, 2.1, 2.2] from public.heat_assignments where event_round_id = rd));
  select id into h from public.heats where event_round_id = rd;
  insert into public.heat_assignments (event_round_id, heat_id, entry_id, position) values (rd, h, e[4], 1.2);
  insert into r values ('joining somebody makes them the other half', (select position = 1.1 from public.heat_assignments where entry_id = e[1]));
  select id into x from public.heat_assignments where entry_id = e[4];
  begin perform public.move_start_list_place(x, h, 2); insert into r values ('no third in a lane', false);
  exception when others then insert into r values ('no third in a lane', sqlerrm = 'lane_full'); end;
  perform public.move_start_list_place(x, h, 2.1);
  insert into r values ('a taken half swaps', (select position = 2.1 from public.heat_assignments where id = x) and (select position = 1.2 from public.heat_assignments where entry_id = e[2]));
  perform public.move_start_list_place(x, h, 5);
  perform public.move_start_list_place(x, h, 2);
  insert into r values ('the lane number alone takes the free half', (select position = 2.1 from public.heat_assignments where id = x));
  begin perform public.move_start_list_place(x, h, 8.1); perform public.move_start_list_place(x, h, 9.1); insert into r values ('no half of a lane that is not there', false);
  exception when others then insert into r values ('no half of a lane that is not there', sqlerrm = 'no_such_lane'); end;
  begin perform public.move_start_list_place(x, h, 2.3); insert into r values ('only .1 and .2', false);
  exception when check_violation then insert into r values ('only .1 and .2', true); end;
  begin perform public.save_start_list(rd4, 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', f[1], 'position', 2.1)))); insert into r values ('one in a lane in the 400m', false);
  exception when others then insert into r values ('one in a lane in the 400m', sqlerrm = 'one_per_lane'); end;
  perform public.save_start_list(rd4, 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', f[1], 'position', 3), jsonb_build_object('entry', f[2], 'position', 4))));
  select id into x from public.heat_assignments where entry_id = f[1];
  perform public.move_start_list_place(x, (select heat_id from public.heat_assignments where id = x), 4);
  insert into r values ('the 400m still swaps', (select position = 3 from public.heat_assignments where entry_id = f[2]));
  insert into r values ('the public list has the halves in order', (select array_agg(position) = array[1.1, 1.2, 2.1, 2.2] from public.public_round_heats(rd)));
  reset role;
  insert into r values ('visitors cannot move anyone', not has_function_privilege('anon', 'public.move_start_list_place(uuid, uuid, numeric)', 'execute'));
  insert into r values ('visitors can read start lists', has_function_privilege('anon', 'public.public_round_heats(uuid)', 'execute'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where ok is not true), 'none') as failed from r;
rollback;
