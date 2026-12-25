-- How a round is timed (20270202000000_round_timing). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (5). Uses Benin Athletics Club and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare org uuid := 'c0ad62fb-6733-45fb-8788-fad556dff652'; me uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  comp uuid; target uuid; senior uuid; u20 uuid; ev uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Timing Meet', 'zz-timing-meet-051', 'track_and_field', 'state', now() + interval '300 days', now() + interval '301 days') returning id into comp;
  insert into public.age_groups (competition_id, name, sort_order) values (comp, 'Senior', 0) returning id into senior;
  insert into public.age_groups (competition_id, name, max_age, sort_order) values (comp, 'U20', 19, 1) returning id into u20;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, '100m', 'women', senior) returning id into ev;
  update public.event_rounds set timing = 'hand' where competition_event_id = ev;
  insert into r values ('a manager chooses hand timing', (select timing = 'hand' from public.event_rounds where competition_event_id = ev));
  begin update public.event_rounds set timing = 'sundial' where competition_event_id = ev; insert into r values ('only hand or fat', false);
  exception when check_violation then insert into r values ('only hand or fat', true); end;
  perform public.set_event_age_groups(ev, array[senior, u20]);
  insert into r values ('another age group keeps it', (select count(*) = 2 from public.event_rounds er join public.competition_events e on e.id = er.competition_event_id where e.competition_id = comp and er.timing = 'hand'));
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Timing Copy', 'zz-timing-copy-051', 'track_and_field', 'state', now() + interval '600 days', now() + interval '601 days') returning id into target;
  perform public.copy_competition_setup(comp, target);
  insert into r values ('copying a meet keeps it', (select count(*) = 2 from public.event_rounds er join public.competition_events e on e.id = er.competition_event_id where e.competition_id = target and er.timing = 'hand'));

  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000000051', 'role', 'authenticated')::text, true);
  update public.event_rounds set timing = 'fat' where competition_event_id = ev;
  execute 'reset role';
  insert into r values ('strangers cannot', (select timing = 'hand' from public.event_rounds where competition_event_id = ev));
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where not ok) failed from r;
rollback;
