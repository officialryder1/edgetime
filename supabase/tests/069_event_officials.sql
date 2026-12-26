-- Officials for chosen events, the call room's Save and DNS for the absent (20270222000000). Run on dev with execute_sql; it rolls back. Expect passed = total (24).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); head uuid := gen_random_uuid(); jump uuid := gen_random_uuid(); desk uuid := gen_random_uuid();
  org uuid; m uuid; lj uuid; sp uuid; a uuid; b uuid; en uuid; en2 uuid; en3 uuid; rd uuid; h uuid; ra uuid; e text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, head, jump, desk]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Event Club', 'zz-event-club-69', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, two_person_approval) values
    (org, 'Zz One', 'zz-one-69', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', true) returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'LJ', 'women') returning id into lj;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'SP', 'women') returning id into sp;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzola', 'Quill', 'female', '2001-01-01') returning id into a;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzina', 'Reed', 'female', '2001-01-01') returning id into b;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, lj, a) returning id into en;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, lj, b) returning id into en2;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, sp, a) returning id into en3;
  insert into public.event_rounds (competition_event_id, kind) select x, 'final' from unnest(array[lj, sp]) x where not exists (select 1 from public.event_rounds where competition_event_id = x);
  select id into rd from public.event_rounds where competition_event_id = lj;
  insert into public.role_assignments (user_id, role, competition_id, event_ids) values (head, 'referee', m, array[lj]), (jump, 'results_official', m, array[lj]), (desk, 'check_in_official', m, null);
  begin insert into public.role_assignments (user_id, role, competition_id, event_ids) values (head, 'competition_viewer', m, array[lj]); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('only officials have events', e is not distinct from 'refused');
  begin insert into public.role_assignments (user_id, role, competition_id, event_ids) values (boss, 'referee', m, '{}'); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('an empty list is refused', e is not distinct from 'refused');

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.save_start_list(rd, null, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', en, 'position', 1), jsonb_build_object('entry', en2, 'position', 2))));
  select id into h from public.heats where event_round_id = rd;

  -- The call room.
  perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true);
  perform public.mark_check_in(en, 'in');
  begin perform public.save_check_in(lj); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('no Save while someone is unmarked', e is not distinct from 'unmarked');
  perform public.mark_check_in(en2, 'absent');
  perform public.save_check_in(lj);
  insert into r values ('Save once all are marked', (select check_in_saved_at is not null from public.competition_events where id = lj));

  -- The event official: own event only.
  perform set_config('request.jwt.claims', json_build_object('sub', jump, 'role', 'authenticated')::text, true);
  insert into r values ('Save alone does not lock the start list', not exists (select 1 from public.result_revisions where heat_id = h));
  begin perform public.mark_check_in(en3, 'in'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot check in another event', e is not distinct from 'refused');
  begin perform public.save_check_in(sp); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('or save it', e is not distinct from 'refused');
  insert into r values ('may enter own, not other', private.can_enter_results(rd) and not private.can_enter_results((select id from public.event_rounds where competition_event_id = sp)));
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); e := null; exception when others then e := 'refused'; end;
  insert into r values ('cannot approve', e is not distinct from 'refused');
  insert into r values ('and that wrote no DNS', not exists (select 1 from public.result_revisions where heat_id = h));
  perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', 612)), null);
  insert into r values ('the first result brings DNS for the absent', (select status = 'dns' from public.current_results where heat_id = h and entry_id = en2));
  insert into r values ('only one DNS row', (select count(*) = 1 from public.result_revisions where heat_id = h and entry_id = en2));
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); e := null; exception when others then e := 'refused'; end;
  insert into r values ('still cannot approve', e is not distinct from 'refused');
  perform public.first_approve_heat(h);
  begin perform public.set_role_events((select id from public.role_assignments where user_id = jump), null); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot give themselves more events', e is not distinct from 'refused');
  begin update public.role_assignments set event_ids = null where user_id = jump; e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('nor by writing the table', e is not distinct from 'refused');

  -- The head official.
  perform set_config('request.jwt.claims', json_build_object('sub', head, 'role', 'authenticated')::text, true);
  insert into r values ('head official: own event only', private.can_approve_results(rd) and not private.can_approve_results((select id from public.event_rounds where competition_event_id = sp)));
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  insert into r values ('head official approves', exists (select 1 from public.heat_approvals where heat_id = h and approved_by = head and revoked_at is null));
  perform public.mark_check_in(en2, 'in');
  insert into r values ('a corrected mark asks for Save again', (select check_in_saved_at is null from public.competition_events where id = lj));

  -- The manager changes events.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  select id into ra from public.role_assignments where user_id = jump;
  perform public.set_role_events(ra, array[sp]);
  insert into r values ('a manager moves an official', (select event_ids = array[sp] from public.role_assignments where id = ra));
  insert into public.invitations (organization_id, competition_id, email, role, token_hash, event_ids)
    values (org, m, jump || '@example.test', 'results_official', encode(extensions.digest('zz-69', 'sha256'), 'hex'), array[lj]);
  perform set_config('request.jwt.claims', json_build_object('sub', jump, 'role', 'authenticated')::text, true);
  insert into r values ('moved: no longer enters', not private.can_enter_results(rd));
  perform public.accept_invitation('zz-69');
  insert into r values ('a second invitation adds events', (select event_ids @> array[lj, sp] and cardinality(event_ids) = 2 from public.role_assignments where user_id = jump));
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform public.set_role_events(ra, null);
  perform set_config('request.jwt.claims', json_build_object('sub', jump, 'role', 'authenticated')::text, true);
  insert into r values ('every event again', private.can_enter_results(rd) and private.can_enter_results((select id from public.event_rounds where competition_event_id = sp)));
  begin perform private.absent_to_dns(h); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('the DNS helper is not callable', e is not distinct from 'refused');
  perform set_config('role', 'anon', true);
  begin perform public.save_check_in(lj); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: refused', e is not distinct from 'refused');
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
