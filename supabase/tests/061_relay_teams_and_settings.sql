-- Relay teams with the registration settings, with and without a meet team (20270211000000, 20270211000100).
-- Run on dev with execute_sql; it rolls back. Expect passed = total (6). Uses the dev Benin Open's club (c0ad62fb…) and
-- the coach f099e6ee… (also its admin) with Amaka, Funke, Ngozi and Efe.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9'; relay uuid; men uuid; women uuid;
  four uuid[] := array['314d0cd4-83ac-4847-8b8a-16bdba27d0e2','0845f595-4e4d-4fe0-8e3c-f459961410b3','b1c2b90a-5fab-41a4-a351-3bda7bb27443','e287548d-5a33-4ba8-8928-fbaad11b0842']::uuid[]; a uuid; b uuid; e text;
begin
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values ('c0ad62fb-6733-45fb-8788-fad556dff652', 'Zz Relays', 'zz-relays-61', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into comp;
  insert into public.competition_events (competition_id, event_code, sex) values (comp, '4x100m', 'women') returning id into relay;
  update public.competitions set status = 'published' where id = comp;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Zz men', 'men') returning id into men;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Zz women', 'women') returning id into women;
  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true); execute 'set local role authenticated';
  a := public.register_relay_team(comp, relay, 'Zz A', four);
  insert into r values ('without a meet team; it waits', (select status = 'pending' from public.registrations where id = a));
  b := public.edit_relay_team(a, 'Zz A2', four, women);
  insert into r values ('changed to one with a meet team', (select meet_team_id = women from public.registrations where id = b));
  begin perform public.edit_relay_team(b, 'Zz A3', four, men); e := null; exception when others then e := sqlerrm; end;
  insert into r values ('women cannot run for a men''s team', e = 'runner_wrong_sex_for_team');
  perform public.decide_registration(b, true);
  insert into r values ('accepted with runners in order', (select array_agg(at.managed_athlete_id order by m.leg) = four from public.relay_members m join public.athletes at on at.id = m.athlete_id where m.entry_id = (select entry_id from public.registrations where id = b)));
  update public.competition_events set max_entries = 1 where id = relay;
  reset role; delete from public.registrations where competition_event_id = relay; execute 'set local role authenticated';
  begin perform public.register_relay_team(comp, relay, 'Zz B', four); e := null; exception when others then e := sqlerrm; end;
  insert into r values ('a full relay refuses', e = 'event_full');
  delete from public.entries where competition_event_id = relay;
  update public.competitions set accept_automatically = true where id = comp;
  a := public.register_relay_team(comp, relay, 'Zz C', four);
  insert into r values ('a team is accepted by itself', (select status = 'accepted' and entry_id is not null from public.registrations where id = a));
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name,'; ') filter (where ok is not true) failed from r;
rollback;
