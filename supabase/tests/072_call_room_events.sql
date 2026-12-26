-- Call room officials for chosen events (20270227000000). Run on dev with execute_sql; it rolls back. Expect passed = total (12).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); cal uuid := gen_random_uuid(); ath uuid; ath2 uuid;
  org uuid; m uuid; lj uuid; sp uuid; en_lj uuid; en_sp uuid; e text; ra uuid;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, cal]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Call Club', 'zz-call-club-72', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Call', 'zz-call-72', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'LJ', 'men') returning id into lj;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'SP', 'men') returning id into sp;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'One', 'male', '2001-01-01') returning id into ath;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'Two', 'male', '2001-01-01') returning id into ath2;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, lj, ath) returning id into en_lj;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (m, sp, ath2) returning id into en_sp;

  -- The manager invites to the long jump only.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.invitations (organization_id, competition_id, email, role, event_ids, token_hash) values
    (org, m, cal || '@example.test', 'check_in_official', array[lj], encode(extensions.digest('c1', 'sha256'), 'hex')),
    (org, m, cal || '@example.test', 'check_in_official', array[sp], encode(extensions.digest('c2', 'sha256'), 'hex'));
  begin insert into public.invitations (organization_id, competition_id, email, role, event_ids, token_hash) values (org, m, 'zz@example.test', 'competition_viewer', array[lj], 'zz72'); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('viewers still take no events', e is not distinct from 'refused');

  perform set_config('request.jwt.claims', json_build_object('sub', cal, 'role', 'authenticated')::text, true);
  perform public.accept_invitation('c1');
  select id into ra from public.role_assignments where user_id = cal;
  insert into r values ('accepting keeps the event', (select event_ids = array[lj] from public.role_assignments where id = ra));
  perform public.mark_check_in(en_lj, 'in');
  insert into r values ('marks in their event', (select checked_in_at is not null from public.entries where id = en_lj));
  begin perform public.mark_check_in(en_sp, 'in'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('no mark in another event', e is not distinct from 'refused');
  insert into r values ('saves their event', public.save_check_in(lj) is not null);
  begin perform public.save_check_in(sp); e := null; exception when insufficient_privilege then e := 'refused'; when others then e := sqlerrm; end;
  insert into r values ('no save of another event', e is not distinct from 'refused');
  begin perform public.set_role_events(ra, null); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('cannot widen their own', e is not distinct from 'refused');
  perform public.accept_invitation('c2');
  insert into r values ('a second invitation adds its event', (select event_ids @> array[lj, sp] and cardinality(event_ids) = 2 from public.role_assignments where id = ra));

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform public.set_role_events(ra, array[sp]);
  insert into r values ('the manager changes the events', (select event_ids = array[sp] from public.role_assignments where id = ra));
  begin perform public.set_role_events(ra, null, array['jump']); e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('no categories for the call room', e is not distinct from 'refused');
  perform public.set_role_events(ra, null);
  perform set_config('request.jwt.claims', json_build_object('sub', cal, 'role', 'authenticated')::text, true);
  insert into r values ('back to every event', private.has_event_role(lj, array['check_in_official']::public.app_role[]) and private.has_event_role(sp, array['check_in_official']::public.app_role[]));

  perform set_config('role', 'anon', true);
  begin perform public.set_role_events(ra, null); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('signed out: may not change events', e is not distinct from 'refused');
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
