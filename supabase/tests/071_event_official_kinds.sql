-- Track, jump and throw officials (20270224000000, 20270225000000). Run on dev with execute_sql; it rolls back. Expect passed = total (14).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); trk uuid := gen_random_uuid(); jmp uuid := gen_random_uuid();
  org uuid; m uuid; m100 uuid; lj uuid; hj uuid; sp uuid; dec uuid; e text; ra uuid;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, trk, jmp]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Kind Club', 'zz-kind-club-71', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Kinds', 'zz-kinds-71', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, '100m', 'men') returning id into m100;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'LJ', 'men') returning id into lj;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'SP', 'men') returning id into sp;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'Dec', 'men') returning id into dec;
  begin insert into public.role_assignments (user_id, role, competition_id, event_groups) values (trk, 'check_in_official', m, array['track']); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('kinds are for event officials only', e is not distinct from 'refused');
  begin insert into public.role_assignments (user_id, role, competition_id, event_groups) values (trk, 'results_official', m, array['swim']); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('an unknown kind is refused', e is not distinct from 'refused');

  -- The manager invites.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.invitations (organization_id, competition_id, email, role, event_groups, token_hash) values
    (org, m, trk || '@example.test', 'results_official', array['track'], encode(extensions.digest('t1', 'sha256'), 'hex'));
  insert into public.invitations (organization_id, competition_id, email, role, event_ids, token_hash) values
    (org, m, trk || '@example.test', 'results_official', array[lj], encode(extensions.digest('t2', 'sha256'), 'hex')),
    (org, m, jmp || '@example.test', 'results_official', array[lj], encode(extensions.digest('j1', 'sha256'), 'hex'));
  insert into r values ('the invitation names its kind', (select event_kinds = array['track'] from public.invitation_preview('t1')) and (select event_kinds = array['jump'] from public.invitation_preview('j1')));

  -- A track official.
  perform set_config('request.jwt.claims', json_build_object('sub', trk, 'role', 'authenticated')::text, true);
  perform public.accept_invitation('t1');
  insert into r values ('track: the 100m and the decathlon', private.has_event_role(m100, array['results_official']::public.app_role[]) and private.has_event_role(dec, array['results_official']::public.app_role[]));
  insert into r values ('not a jump or a throw', not private.has_event_role(lj, array['results_official']::public.app_role[]) and not private.has_event_role(sp, array['results_official']::public.app_role[]));
  perform public.accept_invitation('t2');
  insert into r values ('a second invitation adds its event', (select event_groups = array['track'] and event_ids = array[lj] from public.role_assignments where user_id = trk and competition_id = m));
  insert into r values ('now both, still no throw', private.has_event_role(m100, array['results_official']::public.app_role[]) and private.has_event_role(lj, array['results_official']::public.app_role[]) and not private.has_event_role(sp, array['results_official']::public.app_role[]));
  select id into ra from public.role_assignments where user_id = trk;
  begin perform public.set_role_events(ra, null, null); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot widen their own', e is not distinct from 'refused');

  -- A jump official for one event, then for the kind.
  perform set_config('request.jwt.claims', json_build_object('sub', jmp, 'role', 'authenticated')::text, true);
  perform public.accept_invitation('j1');
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'HJ', 'men') returning id into hj;
  perform set_config('request.jwt.claims', json_build_object('sub', jmp, 'role', 'authenticated')::text, true);
  insert into r values ('a picked event is only that one', private.has_event_role(lj, array['results_official']::public.app_role[]) and not private.has_event_role(hj, array['results_official']::public.app_role[]));
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  select id into ra from public.role_assignments where user_id = jmp;
  perform public.set_role_events(ra, null, array['jump']);
  perform set_config('request.jwt.claims', json_build_object('sub', jmp, 'role', 'authenticated')::text, true);
  insert into r values ('the kind covers events added later', private.has_event_role(hj, array['results_official']::public.app_role[]) and not private.has_event_role(m100, array['results_official']::public.app_role[]));
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform public.set_role_events(ra, null);
  insert into r values ('the call the old site makes still works', (select event_groups is null and event_ids is null from public.role_assignments where id = ra));
  perform set_config('request.jwt.claims', json_build_object('sub', jmp, 'role', 'authenticated')::text, true);
  insert into r values ('without kinds or events: every event, as before', private.has_event_role(sp, array['results_official']::public.app_role[]));

  perform set_config('role', 'anon', true);
  insert into r values ('signed out: may read an invitation', (select count(*) = 1 from public.invitation_preview('j1')));
  begin perform public.set_role_events(ra, null, array['jump']); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: may not change events', e is not distinct from 'refused');
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
