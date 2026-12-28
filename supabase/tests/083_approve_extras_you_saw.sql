-- Approving only the Q, q and reaction times that were on the screen (20270310000000). Run on dev with execute_sql; it rolls back. Expect passed = total (12).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); head uuid := gen_random_uuid(); judge uuid := gen_random_uuid(); org uuid; m uuid; ev uuid; a uuid; b uuid; en uuid; en2 uuid; rd uuid; h uuid; e text; seen jsonb;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, head, judge]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Extra Club', 'zz-extra-83', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Extra', 'zz-extra-83', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  update public.competitions set two_person_approval = false where id = m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'women') returning id into ev;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzola', 'Quill', 'female', '2001-01-01') returning id into a;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzina', 'Reed', 'female', '2001-01-01') returning id into b;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, ev, a) returning id into en;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, ev, b) returning id into en2;
  insert into public.event_rounds (competition_event_id, kind) select ev, 'final' where not exists (select 1 from public.event_rounds where competition_event_id = ev);
  select id into rd from public.event_rounds where competition_event_id = ev;
  insert into public.role_assignments (user_id, role, competition_id) values (head, 'referee', m), (judge, 'results_official', m);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.save_start_list(rd, null, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', en, 'position', 1), jsonb_build_object('entry', en2, 'position', 2))));
  select id into h from public.heats where event_round_id = rd;

  perform set_config('request.jwt.claims', json_build_object('sub', judge, 'role', 'authenticated')::text, true);
  perform public.save_heat_results(h, 1.2, jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', 12000), jsonb_build_object('entry', en2, 'status', 'ok', 'mark', 12100)), null);
  insert into public.result_extras (event_round_id, heat_id, entry_id, advance, reaction) values (rd, h, en, 'Q', 145);
  seen := jsonb_build_object('results', jsonb_build_object(en, 1, en2, 1), 'wind', 1.2);

  perform set_config('request.jwt.claims', json_build_object('sub', head, 'role', 'authenticated')::text, true);
  begin perform public.approve_heat(h, seen || jsonb_build_object('advance', '{}'::jsonb, 'reaction', jsonb_build_object(en, 145)), false); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('a Q set since: refused', e is not distinct from 'results_changed');
  begin perform public.approve_heat(h, seen || jsonb_build_object('advance', jsonb_build_object(en, 'q'), 'reaction', jsonb_build_object(en, 145)), false); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('a q that became Q: refused', e is not distinct from 'results_changed');
  begin perform public.approve_heat(h, seen || jsonb_build_object('advance', jsonb_build_object(en, 'Q'), 'reaction', jsonb_build_object(en, 150)), false); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('another reaction time: refused', e is not distinct from 'results_changed');
  begin perform public.approve_heat(h, seen || jsonb_build_object('advance', jsonb_build_object(en, 'Q'), 'reaction', '{}'::jsonb), true); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('also for a first approval', e is not distinct from 'results_changed');
  insert into r values ('nothing was approved', not exists (select 1 from public.heat_approvals where heat_id = h) and not exists (select 1 from public.heat_first_approvals where heat_id = h));

  -- The first of two approvals.
  perform set_config('request.jwt.claims', json_build_object('sub', judge, 'role', 'authenticated')::text, true);
  perform public.approve_heat(h, seen || jsonb_build_object('advance', jsonb_build_object(en, 'Q'), 'reaction', jsonb_build_object(en, 145)), true);
  insert into r values ('seen as they are: first approval in', exists (select 1 from public.heat_first_approvals where heat_id = h));
  update public.result_extras set reaction = 151 where heat_id = h and entry_id = en;
  insert into r values ('a new reaction time takes it back', not exists (select 1 from public.heat_first_approvals where heat_id = h));
  perform public.approve_heat(h, seen, true);
  insert into r values ('a page without these columns still approves', exists (select 1 from public.heat_first_approvals where heat_id = h));
  insert into public.result_extras (event_round_id, heat_id, entry_id, advance) values (rd, h, en2, '-');
  insert into r values ('so does a new "not through"', not exists (select 1 from public.heat_first_approvals where heat_id = h));

  perform set_config('request.jwt.claims', json_build_object('sub', head, 'role', 'authenticated')::text, true);
  update public.result_extras set advance = null where heat_id = h and entry_id = en2;
  perform public.approve_heat(h, seen || jsonb_build_object('advance', jsonb_build_object(en, 'Q'), 'reaction', jsonb_build_object(en, 151)), false);
  insert into r values ('seen as they are, one cleared again: official', exists (select 1 from public.heat_approvals where heat_id = h and revoked_at is null));
  begin update public.result_extras set advance = 'q' where heat_id = h and entry_id = en; e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('an official heat stays locked', e is not distinct from 'reason_required');
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  begin perform public.approve_heat(h, seen, false); e := null; exception when insufficient_privilege then e := sqlerrm; end;
  insert into r values ('a stranger is refused', e is not distinct from 'not_allowed');
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
