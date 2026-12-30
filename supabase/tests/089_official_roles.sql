-- Meet manager, referee kinds, and hand or electronic timing (20270319000000). Run on dev with execute_sql; it rolls back. Expect passed = total (23).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); mgr uuid := gen_random_uuid(); ref uuid := gen_random_uuid(); judge uuid := gen_random_uuid(); field uuid := gen_random_uuid();
  org uuid; m uuid; m100 uuid; lj uuid; sp uuid; dec uuid; a uuid; en uuid; el uuid; rd uuid; rl uuid; h uuid; hl uuid; e text; n int; res jsonb;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, mgr, ref, judge, field]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Role Club', 'zz-role-club-89', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, two_person_approval) values
    (org, 'Zz Roles', 'zz-roles-89', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', false) returning id into m;
  insert into r values ('a meet starts on hand timing', (select timing = 'hand' from public.competitions where id = m));
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'men') returning id into m100;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'LJ', 'men') returning id into lj;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'SP', 'men') returning id into sp;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'Dec', 'men') returning id into dec;
  insert into public.event_rounds (competition_event_id, kind) select x, 'final' from unnest(array[m100, lj, sp]) x where not exists (select 1 from public.event_rounds where competition_event_id = x);
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzobi', 'Quill', 'male', '2001-01-01') returning id into a;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, m100, a) returning id into en;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, lj, a) returning id into el;
  select id into rd from public.event_rounds where competition_event_id = m100 limit 1;
  select id into rl from public.event_rounds where competition_event_id = lj limit 1;
  insert into public.role_assignments (user_id, role, competition_id, event_groups) values
    (mgr, 'competition_manager', m, null), (ref, 'referee', m, array['track']), (judge, 'results_official', m, array['track']);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.save_start_list(rd, 8, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', en, 'position', 1))));
  perform public.save_start_list(rl, null, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', el, 'position', 1))));
  select id into h from public.heats where event_round_id = rd;
  select id into hl from public.heats where event_round_id = rl;
  res := jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', 10500));

  -- Meet manager: sees, changes nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  insert into r values ('meet manager sees the draft meet, entries and heats', exists (select 1 from public.competitions where id = m) and exists (select 1 from public.entries where id = en) and exists (select 1 from public.heats where id = h));
  update public.competitions set timing = 'fat' where id = m; get diagnostics n = row_count;
  insert into r values ('cannot change the meet', n = 0);
  begin perform public.save_heat_results(h, null, res, null); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot enter results', e is not distinct from 'refused');
  begin perform public.mark_check_in(en, 'in'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot check in', e is not distinct from 'refused');
  begin insert into public.role_assignments (user_id, role, competition_id) values (field, 'competition_viewer', m); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot give roles', e is not distinct from 'refused');

  -- By hand: the chief judge enters, the referee approves.
  perform set_config('request.jwt.claims', json_build_object('sub', judge, 'role', 'authenticated')::text, true);
  perform public.save_heat_results(h, null, res, null);
  insert into r values ('hand: track chief judge enters', exists (select 1 from public.current_results where heat_id = h and mark = 10500));
  insert into r values ('but does not approve', not private.can_approve_results(rd));
  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  insert into r values ('hand: track referee may enter and approve', private.can_enter_results(rd) and private.can_approve_results(rd));
  insert into r values ('track referee has no jumps', not private.can_approve_results(rl));

  -- Electronic, for the whole meet.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  update public.competitions set timing = 'fat' where id = m; get diagnostics n = row_count;
  insert into r values ('the organizer switches to electronic', n = 1);
  insert into r values ('and still enters and approves', private.can_enter_results(rd) and private.can_approve_results(rd));
  perform set_config('request.jwt.claims', json_build_object('sub', judge, 'role', 'authenticated')::text, true);
  begin perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', 9000)), null); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('electronic: chief judge cannot change a time', e is not distinct from 'refused');
  update public.heats set wind = 1.0 where id = h; get diagnostics n = row_count;
  insert into r values ('nor the wind', n = 0);
  insert into r values ('but sees the result', exists (select 1 from public.current_results where heat_id = h and mark = 10500));
  begin perform public.mark_check_in(en, 'in'); e := null; exception when insufficient_privilege then e := 'refused'; when others then e := sqlerrm; end;
  insert into r values ('and may check in', e is distinct from 'refused');
  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('electronic: referee cannot approve', e is not distinct from 'refused');
  insert into r values ('a jump inside the decathlon stays open, its 100m not',
    (select bool_and(private.can_enter_results(x.id) = (d.result_type <> 'time')) and count(*) > 5 from public.event_rounds x join public.event_definitions d on d.code = x.part_code where x.competition_event_id = dec));

  -- One race set to hand by itself, as when the camera fails.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  update public.event_rounds set timing = 'hand' where id = rd;
  -- A field referee, by invitation.
  insert into public.invitations (organization_id, competition_id, email, role, event_groups, token_hash) values
    (org, m, field || '@example.test', 'referee', array['jump', 'throw'], encode(extensions.digest('f89', 'sha256'), 'hex'));
  insert into r values ('the invitation names the field', (select event_kinds @> array['jump', 'throw'] and cardinality(event_kinds) = 2 from public.invitation_preview('f89')));
  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  insert into r values ('a race by hand in an electronic meet: referee approves', exists (select 1 from public.heat_approvals where heat_id = h and approved_by = ref));
  perform set_config('request.jwt.claims', json_build_object('sub', field, 'role', 'authenticated')::text, true);
  perform public.accept_invitation('f89');
  insert into r values ('field referee: jumps and throws, electronic meet or not', private.can_enter_results(rl) and private.can_approve_results(rl) and private.can_approve_results((select id from public.event_rounds where competition_event_id = sp limit 1)));
  insert into r values ('and no track', not private.can_enter_results(rd));

  begin perform set_config('role', 'postgres', true); update public.competitions set timing = 'camera' where id = m; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('no other timing', e is not distinct from 'refused');
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
