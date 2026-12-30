-- Access rules that run once per query (20270303000000) show exactly the rows the original checks allow.
-- Run on dev with execute_sql; it rolls back. Expect passed = total (216).
begin;
create temp table r(name text, ok boolean, seen int) on commit drop;
create temp table people(name text, id uuid) on commit drop;
create temp table comp(id uuid, manage boolean, staff boolean, view boolean) on commit drop;
create temp table rnd(id uuid, staff boolean, enter boolean, see boolean) on commit drop;
create temp table ev(id uuid, view boolean) on commit drop;
create temp table org_ok(id uuid, ok boolean) on commit drop;
grant all on r, people to authenticated, anon;
do $$
declare
  p record; t record; o1 uuid; o2 uuid; m1 uuid; m2 uuid; m3 uuid; big uuid; c uuid; lj uuid; sp uuid; run uuid; rd uuid; h uuid; a uuid; cl uuid; en uuid; tm uuid;
  want text; got text; n int;
begin
  insert into people select x, gen_random_uuid() from unnest(array['platform admin','club admin','manager','head official','jump official','one-event official','viewer','call room','coach','outsider','other club admin']) x;
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select id, id || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from people;
  insert into public.organizations (name, slug, kind, created_by, verified_at) select 'Zz Rules One', 'zz-rules-76-1', 'club', id, now() from people where name = 'club admin' returning id into o1;
  insert into public.organizations (name, slug, kind, created_by) select 'Zz Rules Two', 'zz-rules-76-2', 'club', id from people where name = 'other club admin' returning id into o2;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (o1, 'Zz A', 'zz-a-76', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (o1, 'Zz B', 'zz-b-76', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m2;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (o2, 'Zz C', 'zz-c-76', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m3;
  foreach c in array array[m1, m2, m3] loop
    insert into public.age_groups (competition_id, name, min_age, max_age) values (c, 'Zz', 10, 19);
    insert into public.competition_events (competition_id, event_code, sex) values (c, 'LJ', 'men') returning id into lj;
    insert into public.competition_events (competition_id, event_code, sex, hidden) values (c, 'SP', 'men', true) returning id into sp;
    insert into public.clubs (organization_id, name) select organization_id, 'Zz Club ' || c from public.competitions where id = c returning id into cl;
    insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, club_id) select organization_id, 'Zz', 'One', 'male', '2001-01-01', cl from public.competitions where id = c returning id into a;
    insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) select organization_id, 'Zz', 'NotEntered', 'male', '2001-01-01' from public.competitions where id = c;
    insert into public.bibs (competition_id, athlete_id, number) values (c, a, 7);
    insert into public.competition_teams (competition_id, name, sex) values (c, 'Zz Team', 'men') returning id into tm;
    insert into public.team_members (competition_id, team_id, athlete_id) values (c, tm, a);
    foreach run in array array[lj, sp] loop
      insert into public.entries (competition_id, competition_event_id, athlete_id) values (c, run, a) returning id into en;
      select id into rd from public.event_rounds where competition_event_id = run limit 1;
      if rd is null then insert into public.event_rounds (competition_event_id, kind) values (run, 'final') returning id into rd; end if;
      insert into public.heats (event_round_id, number) values (rd, 1) returning id into h;
      insert into public.heat_assignments (event_round_id, heat_id, entry_id, position) values (rd, h, en, 1);
    end loop;
  end loop;
  update public.competitions set status = 'published', published_at = now() where id = m1;
  -- A real meet with results on dev, when there is one, so results, approvals, attempts and relays are compared too.
  select e.competition_id into big from public.result_revisions v join public.event_rounds x on x.id = v.event_round_id join public.competition_events e on e.id = x.competition_event_id
    order by exists (select 1 from public.field_attempts f join public.event_rounds y on y.id = f.event_round_id join public.competition_events z on z.id = y.competition_event_id where z.competition_id = e.competition_id) desc limit 1;

  insert into public.role_assignments (user_id, role) select id, 'platform_admin' from people where name = 'platform admin';
  insert into public.role_assignments (user_id, role, organization_id) select id, 'org_admin', o1 from people where name = 'club admin' on conflict do nothing;
  insert into public.role_assignments (user_id, role, organization_id) select id, 'org_admin', o2 from people where name = 'other club admin' on conflict do nothing;
  insert into public.role_assignments (user_id, role, organization_id) select id, 'coach', o1 from people where name = 'coach';
  -- Also the meets on dev that have relay teams and requests to enter.
  foreach c in array (select array_agg(distinct v) from unnest(array[m2, big,
    (select e.competition_id from public.relay_members m join public.entries e on e.id = m.entry_id limit 1),
    (select x.competition_id from public.registrations x limit 1)]) v where v is not null) loop
    insert into public.role_assignments (user_id, role, competition_id)
      select id, (case name when 'manager' then 'competition_manager' when 'head official' then 'referee' when 'viewer' then 'competition_viewer' else 'check_in_official' end)::public.app_role, c
      from people where name in ('manager', 'head official', 'viewer', 'call room');
    insert into public.role_assignments (user_id, role, competition_id, event_groups) select id, 'results_official', c, array['jump'] from people where name = 'jump official';
    insert into public.role_assignments (user_id, role, competition_id, event_ids) select id, 'results_official', c, array[(select id from public.competition_events where competition_id = c order by event_code desc limit 1)] from people where name = 'one-event official';
  end loop;

  insert into people values ('signed out', null);
  for p in select * from people loop
    perform set_config('request.jwt.claims', case when p.id is null then '{"role":"anon"}' else json_build_object('sub', p.id, 'role', 'authenticated')::text end, true);
    -- What the original checks say, worked out as the owner of the tables.
    truncate comp, rnd, ev, org_ok;
    insert into comp select x.id, private.can_manage_competition(x.id), private.is_competition_staff(x.id), private.can_view_competition(x.id) from public.competitions x;
    insert into rnd select x.id, private.is_round_staff(x.id), private.can_enter_results(x.id),
      private.can_manage_round(x.id)
      or exists (select 1 from public.competition_events e join public.role_assignments a on a.competition_id = e.competition_id
        where e.id = x.competition_event_id and a.user_id = auth.uid() and a.role = 'competition_manager')
      or private.has_event_role(x.competition_event_id, array['results_official', 'referee']::public.app_role[])
      from public.event_rounds x;
    insert into ev select x.id, private.can_view_event(x.id) from public.competition_events x;
    insert into org_ok select x.id, private.can_manage_org_athletes(x.id) from public.organizations x;
    for t in select * from (values
      ('entries', 'id', 'competition_id in (select id from comp where staff)'),
      ('bibs', 'athlete_id', 'competition_id in (select id from comp where staff)'),
      ('relay_members', 'id', 'entry_id in (select e.id from public.entries e join comp on comp.id = e.competition_id where staff)'),
      ('heats', 'id', 'event_round_id in (select id from rnd where staff or enter)'),
      ('heat_assignments', 'id', 'event_round_id in (select id from rnd where staff or enter)'),
      ('result_revisions', 'id', 'event_round_id in (select id from rnd where staff or enter)'),
      ('heat_approvals', 'id', 'event_round_id in (select id from rnd where staff or enter)'),
      ('heat_first_approvals', 'heat_id', 'event_round_id in (select id from rnd where staff or enter)'),
      ('field_attempts', 'id', 'event_round_id in (select id from rnd where see)'),
      ('result_extras', 'entry_id', 'event_round_id in (select id from rnd where see)'),
      ('athletes', 'id', 'organization_id in (select id from org_ok where ok) or id in (select e.athlete_id from public.entries e join comp on comp.id = e.competition_id where staff) or id in (select m.athlete_id from public.relay_members m join public.entries e on e.id = m.entry_id join comp on comp.id = e.competition_id where staff)'),
      ('clubs', 'id', 'organization_id in (select id from org_ok where ok) or id in (select a.club_id from public.athletes a join public.entries e on e.athlete_id = a.id join comp on comp.id = e.competition_id where staff) or id in (select a.club_id from public.athletes a join public.relay_members m on m.athlete_id = a.id join public.entries e on e.id = m.entry_id join comp on comp.id = e.competition_id where staff)'),
      ('registrations', 'id', 'user_id = auth.uid() or competition_id in (select id from comp where manage)'),
      ('competition_events', 'id', 'id in (select id from ev where view)'),
      ('event_rounds', 'id', 'competition_event_id in (select id from ev where view)'),
      ('age_groups', 'id', 'competition_id in (select id from comp where view)'),
      ('competition_teams', 'id', 'competition_id in (select id from comp where view)'),
      ('team_members', 'athlete_id', 'competition_id in (select id from comp where view)')
    ) v(tab, key, rule) loop
      execute format('select md5(coalesce(string_agg(%I::text, '','' order by %I::text), '''')) from public.%I where %s', t.key, t.key, t.tab, t.rule) into want;
      perform set_config('role', case when p.id is null then 'anon' else 'authenticated' end, true);
      begin
        execute format('select md5(coalesce(string_agg(%I::text, '','' order by %I::text), '''')), count(*) from public.%I', t.key, t.key, t.tab) into got, n;
      exception when insufficient_privilege then got := md5(''); n := -1; want := got; -- the table itself is closed to them
      end;
      perform set_config('role', 'postgres', true);
      insert into r values (p.name || ': ' || t.tab, got = want, n);
    end loop;
  end loop;
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
