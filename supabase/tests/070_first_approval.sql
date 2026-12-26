-- Two approvals: the first makes a heat pending, a head official who is someone else makes it official. 15 checks; rolls back.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); head uuid := gen_random_uuid(); head2 uuid := gen_random_uuid(); jump uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  org uuid; m uuid; lj uuid; sp uuid; a uuid; b uuid; en uuid; en2 uuid; rd uuid; h uuid; e text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, head, head2, jump, other]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz First Club', 'zz-first-club-70', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, two_person_approval) values
    (org, 'Zz Two', 'zz-two-70', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', true) returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'LJ', 'women') returning id into lj;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'SP', 'women') returning id into sp;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzola', 'Quill', 'female', '2001-01-01') returning id into a;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zzina', 'Reed', 'female', '2001-01-01') returning id into b;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, lj, a) returning id into en;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, lj, b) returning id into en2;
  insert into public.event_rounds (competition_event_id, kind) select lj, 'final' where not exists (select 1 from public.event_rounds where competition_event_id = lj);
  select id into rd from public.event_rounds where competition_event_id = lj;
  insert into public.role_assignments (user_id, role, competition_id, event_ids) values
    (head, 'referee', m, array[lj]), (head2, 'referee', m, null), (jump, 'results_official', m, array[lj]), (other, 'results_official', m, array[sp]);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.save_start_list(rd, null, jsonb_build_array(jsonb_build_array(jsonb_build_object('entry', en, 'position', 1), jsonb_build_object('entry', en2, 'position', 2))));
  select id into h from public.heats where event_round_id = rd;

  perform set_config('request.jwt.claims', json_build_object('sub', jump, 'role', 'authenticated')::text, true);
  perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en, 'status', 'ok', 'mark', 612)), null);
  begin perform public.first_approve_heat(h); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('no first approval while someone has no result', e is not distinct from 'results_incomplete');
  perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en2, 'status', 'ok', 'mark', 590)), null);
  perform set_config('request.jwt.claims', json_build_object('sub', head, 'role', 'authenticated')::text, true);
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); e := null; exception when others then e := sqlerrm; end;
  insert into r values ('no final approval before the first', e is not distinct from 'first_approval_needed');
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  begin perform public.first_approve_heat(h); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('an official of another event cannot', e is not distinct from 'refused');
  perform set_config('request.jwt.claims', json_build_object('sub', jump, 'role', 'authenticated')::text, true);
  perform public.first_approve_heat(h);
  insert into r values ('first approval makes it pending, not official',
    exists (select 1 from public.heat_first_approvals where heat_id = h and approved_by = jump) and not exists (select 1 from public.heat_approvals where heat_id = h));
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); e := null; exception when others then e := 'refused'; end;
  insert into r values ('an event official cannot give the final one', e is not distinct from 'refused');
  begin insert into public.heat_first_approvals (heat_id, event_round_id, approved_by) values (h, rd, head); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('the table is not writable directly', e is not distinct from 'refused');
  perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', en2, 'status', 'ok', 'mark', 595)), 'Measured again');
  insert into r values ('a changed result takes the first approval back', not exists (select 1 from public.heat_first_approvals where heat_id = h));

  perform set_config('request.jwt.claims', json_build_object('sub', head, 'role', 'authenticated')::text, true);
  perform public.first_approve_heat(h);
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); e := null; exception when others then e := sqlerrm; end;
  insert into r values ('one person cannot give both', e is not distinct from 'same_approver');
  perform set_config('request.jwt.claims', json_build_object('sub', head2, 'role', 'authenticated')::text, true);
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  insert into r values ('another head official makes it official', exists (select 1 from public.heat_approvals where heat_id = h and approved_by = head2 and revoked_at is null));
  begin perform public.first_approve_heat(h); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('nothing to approve once official', e is not distinct from 'already_official');
  update public.heat_approvals set revoke_reason = 'Wrong mark' where heat_id = h and revoked_at is null;
  insert into r values ('reopened: both approvals again', not exists (select 1 from public.heat_first_approvals where heat_id = h));

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  insert into r values ('a manager may still finish it', exists (select 1 from public.heat_approvals where heat_id = h and approved_by = boss and revoked_at is null));
  update public.heat_approvals set revoke_reason = 'Test' where heat_id = h and revoked_at is null;
  update public.competitions set two_person_approval = false where id = m;
  perform set_config('request.jwt.claims', json_build_object('sub', head, 'role', 'authenticated')::text, true);
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  insert into r values ('two people switched off: one approval is enough', exists (select 1 from public.heat_approvals where heat_id = h and approved_by = head and revoked_at is null));

  perform set_config('role', 'anon', true);
  begin perform public.first_approve_heat(h); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: refused', e is not distinct from 'refused');
  begin perform 1 from public.heat_first_approvals; e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: not visible', e is not distinct from 'refused');
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
